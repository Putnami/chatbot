import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({
  path: "../../.env.local",
});

export default defineConfig({
  dbCredentials: {
    url: process.env.POSTGRES_URL ?? "",
  },
  dialect: "postgresql",
  out: "./src/lib/db/migrations",
  schema: "./src/lib/db/schema.ts",
});
