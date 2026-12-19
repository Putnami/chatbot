import {
  api,
  application,
  http,
  logger,
  securityHeaders,
  staticFiles,
} from "@putnami/application";
import { storagePlugin, storageServer } from "@putnami/storage";
import { react } from "@putnami/web";
import { proxy } from "@/lib/proxy";

// Next.js sent no CSP. The default page policy plus what the app loads:
// pyodide from jsDelivr, model logos from models.dev, KaTeX's data: fonts.
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval'",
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
    .use(http().use(proxy))
    .use(securityHeaders({ contentSecurityPolicy }))
    .use(storagePlugin())
    .use(storageServer())
    .use(api({ prefix: "/api" }))
    // public/ (favicon, Open Graph images), which Next.js served by itself.
    .use(staticFiles())
    .use(react({ securityHeaders: false }));
