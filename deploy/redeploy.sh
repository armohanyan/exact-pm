#!/usr/bin/env bash
# Redeploy Exact PM on the server: pull the latest code from git, back up the database,
# rebuild the image (API + web app are one container) and restart, then wait until it is healthy.
#
# Usage (on the server, from anywhere):
#   /srv/exact-pm/deploy/redeploy.sh            # deploy the current branch (main)
#   /srv/exact-pm/deploy/redeploy.sh my-branch  # deploy another branch
#   SKIP_BACKUP=1 /srv/exact-pm/deploy/redeploy.sh
#
# From your computer:
#   ssh -i ~/.ssh/exactpm_deploy root@178.104.115.86 /srv/exact-pm/deploy/redeploy.sh
set -Eeuo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_FILE="$REPO_DIR/deploy/docker-compose.prod.yml"
ENV_FILE="$REPO_DIR/deploy/.env"
BACKUP_DIR="${BACKUP_DIR:-/srv/exact-pm-backups}"
KEEP_BACKUPS="${KEEP_BACKUPS:-14}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-120}"
BRANCH="${1:-$(git -C "$REPO_DIR" rev-parse --abbrev-ref HEAD)}"

c_blue=$'\e[34m'; c_green=$'\e[32m'; c_red=$'\e[31m'; c_off=$'\e[0m'
step() { printf '\n%s==> %s%s\n' "$c_blue" "$*" "$c_off"; }
ok()   { printf '%s✔ %s%s\n' "$c_green" "$*" "$c_off"; }
fail() { printf '%s✘ %s%s\n' "$c_red" "$*" "$c_off" >&2; exit 1; }
trap 'fail "Redeploy stopped at line $LINENO. Nothing after this step was changed."' ERR

compose() { docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" "$@"; }

# Only one redeploy at a time.
exec 9>/tmp/exact-pm-redeploy.lock
flock -n 9 || fail "Another redeploy is already running."

[[ -f "$ENV_FILE" ]] || fail "Missing $ENV_FILE (JWT_SECRET, POSTGRES_PASSWORD, ...)."
command -v docker >/dev/null || fail "docker is not installed."
APP_PORT="$(grep -E '^APP_PORT=' "$ENV_FILE" | cut -d= -f2- || true)"
APP_PORT="${APP_PORT:-4100}"

cd "$REPO_DIR"

step "1/5  Pull latest code ($BRANCH)"
if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
  git status --short
  fail "The server checkout has local changes. Commit or discard them first (git stash / git checkout -- .)."
fi
PREV_COMMIT="$(git rev-parse HEAD)"
git fetch --prune origin
git checkout -q "$BRANCH"
git pull --ff-only origin "$BRANCH"
NEW_COMMIT="$(git rev-parse HEAD)"
if [[ "$PREV_COMMIT" == "$NEW_COMMIT" ]]; then
  ok "Already up to date at ${NEW_COMMIT:0:7} — rebuilding anyway."
else
  echo "Deploying:"
  git --no-pager log --oneline "$PREV_COMMIT..$NEW_COMMIT"
fi

step "2/5  Back up the database"
if [[ "${SKIP_BACKUP:-0}" == "1" ]]; then
  echo "Skipped (SKIP_BACKUP=1)."
elif [[ -z "$(compose ps -q db 2>/dev/null)" ]]; then
  echo "Database container is not running yet — nothing to back up."
else
  mkdir -p "$BACKUP_DIR"
  chmod 700 "$BACKUP_DIR"
  BACKUP_FILE="$BACKUP_DIR/exact_pm_$(date +%Y%m%d_%H%M%S)_${PREV_COMMIT:0:7}.sql.gz"
  compose exec -T db pg_dump -U exact -d exact_pm --no-owner | gzip > "$BACKUP_FILE"
  chmod 600 "$BACKUP_FILE"
  ok "Saved $BACKUP_FILE ($(du -h "$BACKUP_FILE" | cut -f1))"
  # Keep only the newest $KEEP_BACKUPS backups.
  ls -1t "$BACKUP_DIR"/exact_pm_*.sql.gz 2>/dev/null | tail -n +"$((KEEP_BACKUPS + 1))" | xargs -r rm -f
fi

step "3/5  Build the image (API + web)"
compose build --pull app

step "4/5  Restart"
# The app runs as the unprivileged 'node' user: make sure it owns its upload volume (idempotent).
compose run --rm --no-deps --user root --entrypoint sh app -c 'chown -R node:node /data' >/dev/null
compose up -d --remove-orphans
# Database migrations run automatically when the API starts.

step "5/5  Health check (http://127.0.0.1:$APP_PORT/api/health)"
deadline=$((SECONDS + HEALTH_TIMEOUT))
until curl -fsS "http://127.0.0.1:$APP_PORT/api/health" >/dev/null 2>&1; do
  if (( SECONDS >= deadline )); then
    compose logs --tail=80 app
    trap - ERR
    printf '\n%sThe new version did not become healthy in %ss.%s\n' "$c_red" "$HEALTH_TIMEOUT" "$c_off" >&2
    echo "To roll back the code:  git -C $REPO_DIR checkout $PREV_COMMIT && $0" >&2
    [[ -n "${BACKUP_FILE:-}" ]] && echo "Database backup:        $BACKUP_FILE" >&2
    exit 1
  fi
  sleep 2
done
ok "Healthy."

# Remove old, unused image layers so the disk does not fill up.
docker image prune -f >/dev/null

compose ps
ok "Exact PM ${NEW_COMMIT:0:7} is live."
