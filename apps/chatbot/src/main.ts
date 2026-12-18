import {
  api,
  application,
  http,
  logger,
  staticFiles,
} from "@putnami/application";
import { storagePlugin, storageServer } from "@putnami/storage";
import { react } from "@putnami/web";
import { sessionGuard } from "./lib/auth/middleware";
import { runMigrations } from "./lib/db/migrate";
import "./lib/storage";

const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: http: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://cdn.jsdelivr.net",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

// Was `tsx lib/db/migrate && next build`: the migrations now run when the
// server starts, before it listens.
class MigrationsPlugin {
  async start() {
    await runMigrations();
  }
}

export const app = () => {
  const server = http();
  server.use(sessionGuard);
  return application()
    .use(logger())
    .use(new MigrationsPlugin())
    .use(server)
    .use(staticFiles())
    .use(storagePlugin())
    .use(storageServer())
    .use(api({ prefix: "/api" }))
    .use(react({ securityHeaders: { contentSecurityPolicy } }));
};
