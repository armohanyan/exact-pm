import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { db, usingPglite, closeDb } from './client';

const here = path.dirname(fileURLToPath(import.meta.url));
/** Works from src/db (tsx) and from dist (bundled). */
export const migrationsFolder = path.resolve(here, here.includes(`${path.sep}src${path.sep}`) ? '../../drizzle' : '../drizzle');

export async function runMigrations() {
  if (usingPglite()) await migratePglite(db as never, { migrationsFolder });
  else await migratePg(db, { migrationsFolder });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  runMigrations()
    .then(() => console.log('Migrations applied'))
    .finally(() => closeDb());
}
