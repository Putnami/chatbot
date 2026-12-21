import { resolve } from "node:path";
import type { Plugin } from "@putnami/application";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

// The Next.js build script ran lib/db/migrate.ts before `next build`; the
// server now runs the same Drizzle migrations before it starts. The folder is
// read from the project folder, where the server starts.
export class DatabaseMigrations implements Plugin {
  async migrate(): Promise<void> {
    const url = process.env.POSTGRES_URL;
    if (!url) {
      console.log("POSTGRES_URL not defined, skipping migrations");
      return;
    }
    const connection = postgres(url, { max: 1 });
    try {
      await migrate(drizzle(connection), {
        migrationsFolder: resolve(process.cwd(), "src/lib/db/migrations"),
      });
    } finally {
      await connection.end();
    }
  }
}
