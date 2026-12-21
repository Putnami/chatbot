import {
  api,
  application,
  http,
  logger,
  staticFiles,
} from "@putnami/application";
import { storagePlugin, storageServer } from "@putnami/storage";
import { react } from "@putnami/web";
import { DatabaseMigrations } from "./lib/db/migrate-plugin";
import { sessionGate } from "./lib/session-gate";
import "./lib/storage";

// Next.js sent no policy. The page policy allows what the app loads: model
// logos (models.dev), KaTeX's inline fonts, the Pyodide script and its
// packages (cdn.jsdelivr.net, WebAssembly), and next-themes' inline script by
// its hash; the framework adds its nonce to script-src.
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' https://cdn.jsdelivr.net 'sha256-eMuh8xiwcX72rRYNAGENurQBAcH7kLlAUQcoOri3BIo='",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://cdn.jsdelivr.net",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

export const app = () =>
  application()
    .use(logger())
    .use(new DatabaseMigrations())
    .use(http().use(sessionGate))
    .use(storagePlugin())
    .use(storageServer())
    .use(api({ prefix: "/api" }))
    .use(staticFiles())
    .use(react({ securityHeaders: { contentSecurityPolicy } }));
