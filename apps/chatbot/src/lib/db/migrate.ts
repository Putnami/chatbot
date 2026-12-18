import { existsSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

// Beside this module in development; in the compiled executable the module
// lives in the bundle, so the folder is read from the project directory the
// executable starts in (or MIGRATIONS_DIR).
function migrationsFolder() {
  const candidates = [
    process.env.MIGRATIONS_DIR,
    new URL("./migrations", import.meta.url).pathname,
    join(process.cwd(), "src/lib/db/migrations"),
  ].filter((dir): dir is string => Boolean(dir));
  return (
    candidates.find((dir) => existsSync(join(dir, "meta/_journal.json"))) ??
    candidates.at(-1) ??
    "src/lib/db/migrations"
  );
}

/** Applies the Drizzle migrations; was run by `next build`, now at startup. */
export async function runMigrations() {
  if (!process.env.POSTGRES_URL) {
    console.log("POSTGRES_URL not defined, skipping migrations");
    return;
  }

  const connection = postgres(process.env.POSTGRES_URL, {
    max: 1,
    onnotice: () => undefined,
  });
  const db = drizzle(connection);
  const start = Date.now();
  await migrate(db, { migrationsFolder: migrationsFolder() });
  await connection.end();
  console.log("Migrations completed in", Date.now() - start, "ms");
}

if (import.meta.main) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Migration failed");
      console.error(err);
      process.exit(1);
    });
}
