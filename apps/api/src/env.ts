import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4000),
  HOST: z.string().default('0.0.0.0'),
  /**
   * postgres://… for a real PostgreSQL server (recommended, see docker-compose.yml).
   * If empty, an embedded PGlite database is stored in DATA_DIR/pgdata — zero-setup local development.
   */
  DATABASE_URL: z.string().optional().default(''),
  DATA_DIR: z.string().default('./.data'),
  JWT_SECRET: z.string().min(16).default('dev-only-secret-change-me-please'),
  WEB_ORIGIN: z.string().default('http://localhost:5173'),
  /** Send the session cookie only over HTTPS. Defaults to on in production; set to false only for a plain-HTTP deploy. */
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  /**
   * Trust X-Forwarded-* from a reverse proxy (nginx) so rate limits and logs see the real client IP.
   * Set to true (or a hop count / CIDR list) ONLY when the app port is not reachable directly from the internet.
   */
  TRUST_PROXY: z.string().optional(),
  /** Optional — enables AI risk suggestions with Claude (Ռս-2). Falls back to the built-in risk library. */
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default('claude-sonnet-5-5'),
  /** Serve the built web app from this folder (production single-container deploy). */
  WEB_DIST: z.string().optional(),
});

export const env = schema.parse(process.env);
if (env.NODE_ENV === 'production' && (env.JWT_SECRET.startsWith('dev-only') || env.JWT_SECRET.length < 32)) {
  throw new Error('JWT_SECRET must be set in production (at least 32 random characters)');
}

/** HTTPS-only cookies and headers: on in production unless a plain-HTTP deploy opts out. */
export const secureTransport = env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : env.NODE_ENV === 'production';

/** Origins allowed to call the API with cookies (CORS + CSRF origin check). */
export const allowedOrigins = env.WEB_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);

/** Fastify `trustProxy` value from TRUST_PROXY. */
export function trustProxyOption(): boolean | string | ((addr: string, hop: number) => boolean) {
  const v = env.TRUST_PROXY?.trim();
  if (!v || v === 'false') return false;
  if (v === 'true') return true;
  if (/^\d+$/.test(v)) {
    const hops = Number(v);
    return (_addr, hop) => hop < hops;
  }
  return v;
}
