import {
  api,
  application,
  http,
  logger,
  staticFiles,
} from "@putnami/application";
import { storagePlugin, storageServer } from "@putnami/storage";
import { react } from "@putnami/web";
import { proxy } from "@/lib/proxy";
import "@/lib/storage/files";

// The page policy: the default, plus the hosts the app loads from.
const contentSecurityPolicy = [
  "default-src 'self'",
  // The two hashes allow the inline scripts next-themes injects.
  "script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval' 'sha256-eMuh8xiwcX72rRYNAGENurQBAcH7kLlAUQcoOri3BIo=' 'sha256-LpRbdc2nZ9+UFZ+LLtSe971UwO2jM9wyhMCZKg9EUVc='",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://avatar.vercel.sh https://models.dev",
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
    .use(storagePlugin())
    .use(storageServer())
    .use(staticFiles())
    .use(api({ prefix: "/api" }))
    .use(react({ securityHeaders: { contentSecurityPolicy } }));
