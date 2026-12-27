import { sql } from 'drizzle-orm';
import { closeDb, db } from '../db/client';
import { runMigrations } from '../db/migrate';
import { DEMO_PASSWORD, seedCore } from './core';
import { seedFinance } from './finance';
import { seedResources } from './resources';
import { seedControl } from './control';

/** Resets the database and loads the demo data set. */
async function main() {
  await runMigrations();
  const tables = await db.execute<{ tablename: string }>(sql`select tablename from pg_tables where schemaname = 'public' and tablename not like '__drizzle%'`);
  const names = (tables as unknown as { rows: { tablename: string }[] }).rows.map((r) => `"${r.tablename}"`);
  if (names.length) await db.execute(sql.raw(`truncate ${names.join(', ')} restart identity cascade`));
  const ctx = await seedCore();
  await seedFinance(ctx);
  await seedResources(ctx);
  await seedControl(ctx);
  console.log(`Seed complete. Log in with e.g. lilit@exact.am / ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
