import { resolve } from 'node:path';
import type { Plugin } from '@putnami/application';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

// What the Next.js build script ran before `next build` (tsx lib/db/migrate):
// the Drizzle migrations, now before the server starts. The folder is read
// from the working directory, the project folder.
export const databaseMigrations = (): Plugin => ({
  async migrate() {
    const url = process.env.POSTGRES_URL;
    if (!url) {
      console.log('POSTGRES_URL not defined, skipping migrations');
      return;
    }

    const connection = postgres(url, { max: 1 });
    try {
      const start = Date.now();
      await migrate(drizzle(connection), {
        migrationsFolder: resolve(process.cwd(), 'src/lib/db/migrations'),
      });
      console.log('Migrations completed in', Date.now() - start, 'ms');
    } finally {
      await connection.end();
    }
  },
});
