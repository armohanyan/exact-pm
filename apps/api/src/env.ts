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
  /** Optional — enables AI risk suggestions with Claude (Ռս-2). Falls back to the built-in risk library. */
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default('claude-sonnet-5-5'),
  /** Serve the built web app from this folder (production single-container deploy). */
  WEB_DIST: z.string().optional(),
});

export const env = schema.parse(process.env);
if (env.NODE_ENV === 'production' && env.JWT_SECRET.startsWith('dev-only')) {
  throw new Error('JWT_SECRET must be set in production');
}
