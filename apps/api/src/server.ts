import { buildApp } from './app';
import { runMigrations } from './db/migrate';
import { env } from './env';

await runMigrations();
const app = await buildApp();
await app.listen({ port: env.PORT, host: env.HOST });
console.log(`Exact PM API listening on http://localhost:${env.PORT}`);
