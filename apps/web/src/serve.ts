import { bootstrapServe } from "@putnami/application";
import { runMigrations } from "./lib/db/migrate";
import { app } from "./main";

await runMigrations();
await bootstrapServe(app);
