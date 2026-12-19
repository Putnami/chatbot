import { resolve } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

// What the Next.js build script ran before `next build` (tsx lib/db/migrate)
// runs before the server starts. The folder is read from the project folder,
// where the server is started.
export async function runMigrations() {
  if (!process.env.POSTGRES_URL) {
    console.log("POSTGRES_URL not defined, skipping migrations");
    return;
  }

  const connection = postgres(process.env.POSTGRES_URL, { max: 1 });
  const db = drizzle(connection);

  console.log("Running migrations...");

  const start = Date.now();
  await migrate(db, {
    migrationsFolder: resolve(process.cwd(), "src/lib/db/migrations"),
  });
  const end = Date.now();

  console.log("Migrations completed in", end - start, "ms");
  await connection.end();
}
