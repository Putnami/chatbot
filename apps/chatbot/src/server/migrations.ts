// Applies the Drizzle migrations before the server listens: the Next.js app
// ran them in its build script (`tsx lib/db/migrate && next build`).
import type { Plugin } from "@putnami/application";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

export const MIGRATIONS_FOLDER =
  process.env.MIGRATIONS_FOLDER ?? "src/lib/db/migrations";

export function databaseMigrations(): Plugin {
  return {
    name: "drizzle-migrations",
    async migrate() {
      const url = process.env.POSTGRES_URL;
      if (!url) {
        return;
      }
      const connection = postgres(url, { max: 1, onnotice: () => undefined });
      try {
        await migrate(drizzle(connection), {
          migrationsFolder: MIGRATIONS_FOLDER,
        });
      } finally {
        await connection.end();
      }
    },
  };
}
