import { api, application, http, logger, staticFiles } from '@putnami/application';
import { storagePlugin, storageServer } from '@putnami/storage';
import { react } from '@putnami/web';
import { databaseMigrations } from '@/lib/db/migrate';
import { proxy } from '@/lib/proxy';
import '@/lib/storage';

// The page policy: the default, plus what the app loads (see the migration plan).
const contentSecurityPolicy = [
  "default-src 'self'",
  // next-themes injects an inline script: allowed by its hash.
  "script-src 'self' https://cdn.jsdelivr.net 'unsafe-eval' 'wasm-unsafe-eval' 'sha256-eMuh8xiwcX72rRYNAGENurQBAcH7kLlAUQcoOri3BIo='",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://avatar.vercel.sh https://models.dev",
  "font-src 'self' data:",
  "connect-src 'self' https://cdn.jsdelivr.net",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export const app = () =>
  application()
    .use(logger())
    .use(databaseMigrations())
    .use(http().use(proxy))
    .use(storagePlugin())
    .use(storageServer())
    .use(staticFiles())
    .use(api({ prefix: '/api' }))
    .use(react({ securityHeaders: { contentSecurityPolicy } }));
