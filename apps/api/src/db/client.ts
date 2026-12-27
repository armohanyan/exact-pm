import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { env } from '../env';
import * as schema from './schema';

export type DB = ReturnType<typeof drizzlePg<typeof schema>>;

let pglite: PGlite | null = null;

function create(): DB {
  if (env.DATABASE_URL) {
    const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 10 });
    return drizzlePg(pool, { schema });
  }
  const dir = path.resolve(env.DATA_DIR, 'pgdata');
  mkdirSync(dir, { recursive: true });
  pglite = new PGlite(dir);
  // Both drivers expose the same query-builder API; the cast keeps one type across the codebase.
  return drizzlePglite(pglite, { schema }) as unknown as DB;
}

export const db = create();
export const usingPglite = () => pglite !== null;
export const closeDb = async () => {
  if (pglite) await pglite.close();
};
export { schema };
