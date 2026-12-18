import {
  api,
  application,
  http,
  logger,
  staticFiles,
} from "@putnami/application";
import { storagePlugin, storageServer } from "@putnami/storage";
import { react } from "@putnami/web";
import "./lib/env";
import { guestSessionMiddleware } from "./lib/auth/middleware";
import "./lib/storage";

// The default policy, widened for what the chat loads: Pyodide from jsDelivr
// (Python code artifacts) and images from any HTTPS origin (attachments).
const contentSecurityPolicy = [
  "default-src 'self'",
  // The hash is next-themes' inline script, which sets the theme class before
  // the first paint.
  "script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval' 'sha256-eMuh8xiwcX72rRYNAGENurQBAcH7kLlAUQcoOri3BIo='",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://cdn.jsdelivr.net",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

export const app = () =>
  application()
    .use(logger())
    .use(http().use(guestSessionMiddleware))
    .use(storagePlugin())
    .use(storageServer())
    .use(staticFiles())
    .use(api({ prefix: "/api" }))
    .use(react({ securityHeaders: { contentSecurityPolicy } }));
