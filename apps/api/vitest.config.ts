import { defineConfig } from 'vitest/config';

/** Test files share one embedded PGlite data directory, which allows a single process — run files one after another. */
export default defineConfig({
  test: { fileParallelism: false },
});
