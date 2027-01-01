import type { ReactNode } from 'react';
import { Link, NavLink, Outlet, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Banknote,
  Bell,
  BookOpen,
  Briefcase,
  CalendarRange,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileSignature,
  FolderKanban,
  Gauge,
  Layers,
  ListChecks,
  Lock,
  LogOut,
  Menu,
  NotebookPen,
  Package,
  Settings,
  ShieldAlert,
  Users,
  UsersRound,
} from 'lucide-react';
import type { Feature, Module } from '@exact/shared';
import { useAuth } from '@/auth/AuthContext';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDateTime } from '@/lib/format';
import { cx, Drawer, focusRing, IconButton, Popover } from '@/components/ui';
import { useDisclosure } from '@/lib/dom';
import { ProjectProvider, useProject, type Project } from '@/project/ProjectContext';

interface Program {
  id: string;
  code: string;
  name: string;
}

function LanguageSwitch({ block }: { block?: boolean }) {
  const { t, i18n } = useTranslation();
  return (
    <div role="group" aria-label={t('common.language')} className={cx('flex overflow-hidden rounded-lg ring-1 ring-slate-200', block && 'w-full')}>
      {(['hy', 'ru', 'en'] as const).map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={i18n.language === l}
          onClick={() => {
            void i18n.changeLanguage(l);
            void api.patch('/auth/me', { locale: l }).catch(() => {});
          }}
          className={cx(
            'px-2 py-1 text-xs font-semibold uppercase pointer-coarse:py-2',
            focusRing,
            block && 'flex-1',
            i18n.language === l ? 'bg-brand-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50',
          )}
        >
          {l === 'hy' ? 'Հայ' : l}
        </button>
      ))}
    </div>
  );
}

function Notifications() {
  const { t } = useTranslation();
  const menu = useDisclosure();
  const q = useApi<
    {
      id: string;
      text: string;
      link: string | null;
      read: boolean;
      createdAt: string;
    }[]
  >('/notifications', { refetchInterval: 60_000 });
  const readAll = useAction(() => api.post('/notifications/read-all'), {
    invalidate: ['/notifications'],
  });
  const unread = q.data?.filter((n) => !n.read).length ?? 0;
  return (
    <Popover
      open={menu.open}
      onClose={menu.onClose}
      trigger={<IconButton label={t('common.notifications')} icon={<Bell className="size-5" />} badge={unread} aria-expanded={menu.open} onClick={menu.onToggle} />}
    >
      <div className="sticky top-0 flex items-center justify-between border-b bg-white px-4 py-2 text-sm font-semibold">
        {t('common.notifications')}
        {unread > 0 && (
          <button type="button" className="text-xs font-normal text-brand-600 pointer-coarse:py-2" onClick={() => readAll.mutate()}>
            {t('common.markAllRead')}
          </button>
        )}
      </div>
      {(q.data ?? []).length === 0 && <p className="p-4 text-sm text-slate-400">{t('common.noNotifications')}</p>}
      {q.data?.map((n) => (
        <Link key={n.id} to={n.link ?? '#'} onClick={menu.onClose} className={cx('block border-b border-slate-50 px-4 py-3 text-sm hover:bg-slate-50', !n.read && 'bg-brand-50/50')}>
          <div>{n.text}</div>
          <div className="mt-0.5 text-xs text-slate-400">{fmtDateTime(n.createdAt)}</div>
        </Link>
      ))}
    </Popover>
  );
}

/** Avatar menu: profile & organization, language, sign out (here or on every device). */
function UserMenu() {
  const { user, logout } = useAuth();
  const { t } = useTranslation();
  const menu = useDisclosure();
  const logoutAll = async () => {
    await api.post('/auth/logout-all').catch(() => {});
    await logout();
  };
  const item = 'flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 pointer-coarse:py-3';
  return (
    <Popover
      open={menu.open}
      onClose={menu.onClose}
      className="sm:w-64"
      trigger={
        <button
          type="button"
          onClick={menu.onToggle}
          aria-expanded={menu.open}
          aria-label={t('common.account')}
          className={cx('flex items-center gap-2 rounded-lg p-1 text-sm text-slate-600 hover:bg-slate-100 lg:px-2', focusRing)}
        >
          <span className="flex size-8 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">{user?.name.slice(0, 1)}</span>
          <span className="hidden max-w-32 truncate lg:inline">{user?.name}</span>
        </button>
      }
    >
      <div className="border-b border-slate-100 px-4 py-3">
        <div className="truncate text-sm font-semibold text-slate-900">{user?.name}</div>
        <div className="truncate text-xs text-slate-500">{user?.email}</div>
      </div>
      <Link to="/org" onClick={menu.onClose} className={item}>
        <Settings className="size-4 text-slate-400" /> {t('menu.orgSettings')}
      </Link>
      <div className="px-4 py-2.5">
        <div className="mb-1.5 text-xs text-slate-500">{t('common.language')}</div>
        <LanguageSwitch block />
      </div>
      <div className="border-t border-slate-100">
        <button type="button" className={item} onClick={() => void logout()}>
          <LogOut className="size-4 text-slate-400" /> {t('actions.logout')}
        </button>
        <button type="button" className={cx(item, 'text-rose-600')} onClick={() => void logoutAll()}>
          <LogOut className="size-4" /> {t('common.logoutAll')}
        </button>
      </div>
    </Popover>
  );
}

/** Մ-2: the level is always visible at the very top — Portfolio › Program › Project. */
function Breadcrumb() {
  const { t } = useTranslation();
  const { projectId, programId } = useParams();
  const { org } = useAuth();
  const navigate = useNavigate();
  const projects = useApi<Project[]>('/projects');
  const programs = useApi<Program[]>('/programs');
  const project = projects.data?.find((p) => p.id === projectId);
  const program = programs.data?.find((p) => p.id === (programId ?? project?.programId));
  const multi = (org?.plan ?? 1) >= 3;
  // On phones inside a project only the project picker is shown; the upper levels come back from `md` up.
  const upper = projectId ? 'hidden md:flex' : 'flex';
  const crumb = 'min-w-0 max-w-[12rem] whitespace-nowrap rounded px-1.5 py-0.5 hover:bg-slate-100';
  const caption = 'hidden text-[10px] uppercase tracking-wide text-slate-400 md:block';
  return (
    <nav aria-label={t('levels.portfolio')} className="flex min-w-0 items-center gap-1 text-sm">
      {multi && (
        <>
          <Link to="/" className={cx(upper, 'flex-col', crumb, !program && !project ? 'font-semibold text-slate-900' : 'text-slate-500')}>
            <span className={caption}>{t('levels.portfolio')}</span>
            <span className="truncate">{org?.name}</span>
          </Link>
          {program && (
            <>
              <ChevronRight className={cx(upper, 'size-4 shrink-0 text-slate-300')} />
              <Link to={`/programs/${program.id}`} className={cx(upper, 'flex-col', crumb, !project ? 'font-semibold text-slate-900' : 'text-slate-500')}>
                <span className={caption}>{t('levels.program')}</span>
                <span className="truncate">{program.code}</span>
              </Link>
            </>
          )}
        </>
      )}
      {projectId && (
        <>
          {multi && <ChevronRight className="hidden size-4 shrink-0 text-slate-300 md:block" />}
          <div className="min-w-0 flex-1 px-1.5 md:flex-none">
            <span className={caption}>{t('levels.project')}</span>
            <select
              aria-label={t('levels.project')}
              value={projectId}
              onChange={(e) => navigate(`/p/${e.target.value}`)}
              className="w-full truncate border-0 bg-transparent p-0 pr-6 text-sm font-semibold text-slate-900 focus:ring-0 md:max-w-xs"
            >
              {projects.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
          </div>
        </>
      )}
    </nav>
  );
}

function TopBar({ onMenu }: { onMenu?: () => void }) {
  const { t } = useTranslation();
  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-1.5 border-b border-slate-200 bg-white/95 px-2 pt-[env(safe-area-inset-top)] backdrop-blur sm:gap-3 sm:px-4">
      {onMenu && <IconButton label={t('common.openMenu')} icon={<Menu className="size-5" />} onClick={onMenu} className="md:hidden" />}
      <Link to="/" className={cx('flex shrink-0 items-center gap-2 rounded-lg', focusRing)}>
        <img src="/favicon.svg" className="size-7" alt="Exact PM" />
        <span className="hidden font-semibold text-brand-900 lg:inline">Exact PM</span>
      </Link>
      <div className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />
      <div className="min-w-0 flex-1">
        <Breadcrumb />
      </div>
      <div className="hidden lg:block">
        <LanguageSwitch />
      </div>
      <Notifications />
      <UserMenu />
    </header>
  );
}

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  module: Module;
  feature?: Feature;
  alt?: Module[];
}

/** Menu built around the PM's work (section "Հիմնական մենյու"): Dashboard, 7 domains in spec order, execution, meetings, tasks, issues. */
function useNav(): { title?: string; items: NavItem[] }[] {
  const { t } = useTranslation();
  const i = (to: string, label: string, icon: ReactNode, module: Module, feature?: Feature, alt?: Module[]): NavItem => ({ to, label: t(label), icon, module, feature, alt });
  const s = 'size-4';
  return [
    { items: [i('', 'menu.dashboard', <Gauge className={s} />, 'dashboard')] },
    {
      title: t('menu.domains'),
      items: [
        i('scope', 'menu.scope', <Layers className={s} />, 'scope'),
        i('finance', 'menu.finance', <Banknote className={s} />, 'finance'),
        i('schedule', 'menu.schedule', <CalendarRange className={s} />, 'schedule'),
        i('resources', 'menu.resources', <Package className={s} />, 'resources'),
        i('risks', 'menu.risks', <ShieldAlert className={s} />, 'risks', 'risks'),
        i('stakeholders', 'menu.stakeholders', <UsersRound className={s} />, 'stakeholders', 'stakeholders'),
        i('governance', 'menu.governance', <Briefcase className={s} />, 'governance', 'changeRequests'),
      ],
    },
    {
      title: t('menu.execution'),
      items: [
        i('execution/daily-log', 'menu.dailyLog', <NotebookPen className={s} />, 'execution', 'actuals'),
        i('execution/checklists', 'menu.checklists', <ClipboardCheck className={s} />, 'execution', 'quality'),
        i('execution/acts', 'menu.acts', <FileSignature className={s} />, 'execution', 'acts', ['finance']),
      ],
    },
    {
      items: [
        i('meetings', 'menu.meetings', <Users className={s} />, 'meetings', 'registers'),
        i('tasks', 'menu.tasks', <ListChecks className={s} />, 'tasks', 'registers'),
        i('issues', 'menu.issues', <AlertTriangle className={s} />, 'issues', 'registers'),
      ],
    },
    {
      items: [i('settings', 'menu.settings', <Settings className={s} />, 'settings')],
    },
  ];
}

/**
 * Project menu. `compact` = icon rail for tablets (md..lg): icons only, the label is the tooltip.
 */
function ProjectSidebar({ onNavigate, compact }: { onNavigate?: () => void; compact?: boolean }) {
  const p = useProject();
  const groups = useNav();
  const { t } = useTranslation();
  return (
    <nav aria-label={p.project.name} className={cx('flex h-full flex-col overflow-y-auto', compact ? 'items-center gap-2 px-2 py-3' : 'gap-4 p-3')}>
      {!compact && (
        <div className="rounded-xl bg-gradient-to-br from-brand-900 to-brand-700 p-3 text-white">
          <div className="text-[11px] uppercase tracking-wide text-brand-200">
            {t(`kinds.${p.project.kind}`)} · {t(`sides.${p.access.side}`)}
          </div>
          <div className="mt-0.5 font-semibold leading-tight">{p.project.name}</div>
          <div className="mt-1 flex flex-wrap gap-1">
            {p.access.roles.map((r) => (
              <span key={r} className="rounded bg-white/15 px-1.5 py-0.5 text-[10px]">
                {t(`roles.${r}`)}
              </span>
            ))}
          </div>
        </div>
      )}
      {groups.map((g, gi) => {
        const items = g.items.filter((it) => p.can(it.module) || it.alt?.some((m) => p.can(m)));
        if (items.length === 0) return null;
        return (
          <div key={gi} className={cx(compact && 'w-full border-b border-slate-100 pb-2 last:border-0')}>
            {g.title && !compact && <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{g.title}</div>}
            <ul className="space-y-0.5">
              {items.map((it) => {
                const locked = it.feature && !p.has(it.feature);
                return (
                  <li key={it.to}>
                    <NavLink
                      end={it.to === ''}
                      to={`/p/${p.project.id}${it.to ? `/${it.to}` : ''}`}
                      onClick={onNavigate}
                      title={compact ? it.label : undefined}
                      aria-label={compact ? it.label : undefined}
                      className={({ isActive }) =>
                        cx(
                          'flex items-center rounded-lg text-sm transition',
                          focusRing,
                          compact ? 'relative size-11 justify-center' : 'gap-2.5 px-2.5 py-2 pointer-coarse:py-3',
                          isActive ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                          locked && 'opacity-60',
                        )
                      }
                    >
                      {it.icon}
                      {!compact && <span className="flex-1 truncate">{it.label}</span>}
                      {locked && <Lock className={cx('size-3.5 text-slate-400', compact && 'absolute bottom-1 right-1 size-3')} />}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      {!compact && (
        <div className="mt-auto border-t border-slate-100 pt-3 text-xs text-slate-400">
          <div>{p.org.name}</div>
          <div>{t(`plan.${p.org.plan}`)}</div>
          <div className="mt-3 lg:hidden">
            <LanguageSwitch block />
          </div>
        </div>
      )}
    </nav>
  );
}

/**
 * Project shell.
 *   phone  (< 768px):  top bar + menu in a slide-in drawer
 *   tablet (768–1023): top bar + icon rail
 *   desktop (≥ 1024):  top bar + full sidebar
 */
export function ProjectLayout() {
  const drawer = useDisclosure();
  return (
    <ProjectProvider>
      <div className="flex min-h-full flex-col">
        <TopBar onMenu={drawer.onOpen} />
        <div className="flex flex-1">
          <aside className="no-print sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-16 shrink-0 border-r border-slate-200 bg-white md:block lg:hidden">
            <ProjectSidebar compact />
          </aside>
          <aside className="no-print sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
            <ProjectSidebar />
          </aside>
          <Drawer open={drawer.open} onClose={drawer.onClose} title="Exact PM">
            <ProjectSidebar onNavigate={drawer.onClose} />
          </Drawer>
          <main className="min-w-0 flex-1 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-5 lg:p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </ProjectProvider>
  );
}

export function OrgLayout() {
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <div className="flex min-h-full flex-col">
      <TopBar />
      <div className="border-b border-slate-200 bg-white no-print">
        <nav className="scrollbar-none mx-auto flex max-w-7xl gap-1 overflow-x-auto px-2 sm:px-4">
          {[
            ['/', 'menu.portfolio', <FolderKanban key="a" className="size-4" />],
            ['/norm-base', 'menu.normBase', <BookOpen key="b" className="size-4" />],
            ['/checklist-templates', 'menu.checklists', <ClipboardList key="c" className="size-4" />],
            ...(user?.isOrgAdmin ? [['/org', 'menu.orgSettings', <Settings key="d" className="size-4" />]] : []),
          ].map(([to, label, icon]) => (
            <NavLink
              key={to as string}
              to={to as string}
              end
              className={({ isActive }) =>
                cx(
                  '-mb-px flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm pointer-coarse:py-3',
                  focusRing,
                  isActive ? 'border-brand-600 font-semibold text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800',
                )
              }
            >
              {icon}
              {t(label as string)}
            </NavLink>
          ))}
        </nav>
      </div>
      <main className="mx-auto w-full max-w-7xl flex-1 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-5 lg:p-6">
        <Outlet />
      </main>
    </div>
  );
}
