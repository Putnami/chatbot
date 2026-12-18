import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const migrationsFolder = new URL("./migrations", import.meta.url).pathname;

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
  await migrate(db, { migrationsFolder });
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
