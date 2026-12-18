# Vercel and Next.js services (M15, X6)

| Before | After | How |
|---|---|---|
| `@vercel/blob` `put()` | a public `Bucket` of `@putnami/storage` | guided, below |
| `@vercel/functions` `geolocation`, `ipAddress`, `Geo` | `lib/http/request` (the same header reads) | codemod `next-imports` |
| `@vercel/functions` `waitUntil`, `after()` of `next/server` | call the function, or `() => undefined` where a library wants a `waitUntil` | guided |
| `@vercel/analytics`, `@vercel/speed-insights` | dropped (or the vendor's framework-free script) | `prune-deps` |
| `@vercel/otel`, `instrumentation.ts` | `telemetry()` of `@putnami/application`, on when `OTEL_EXPORTER_OTLP_ENDPOINT` is set | guided |
| `instrumentation-client.ts` | a module the root layout imports in an effect | guided |
| `botid` (`checkBotId`, `withBotId`) | dropped: no equivalent; say so | guided |
| `@vercel/kv`, `@upstash/*`, `redis` | unchanged: they are Node clients | none |
| `next/font/google`, `next/font/local` | the CSS `@font-face` or `@import` of the font; drop when the CSS never reads the font variables | guided |
| `next/script` | a `useEffect` that appends the script (`lazyOnload`: after `load`) or a `<script>` in the layout | guided |
| `next/dynamic` | `React.lazy` + `<Suspense>`; `ssr: false` → render after hydration | guided |
| `import "server-only"` | removed (it throws under Bun) | codemod `server-only` |
| `next.config` | dropped key by key; the inventory says what each key did | guided |

## Storage (Vercel Blob)

- A public bucket of `@putnami/storage` (file backend in development):
  `storagePlugin()` in `main.ts`, `storage("<bucket>").put(key, bytes,
  { contentType })`. Keep the answer shape the client reads (`url`,
  `pathname`, `contentType`).
- Vercel Blob added a random suffix to names: use `<uuid>/<name>` keys.
- F14: the file backend's `url()` answers a path on disk, and the React
  plugin answers `/_storage/*` with its not-found page when the request
  accepts HTML. Serve the objects from an API route
  (`GET /api/files/:key` reading `storage(bucket).get(key)`) and build the
  URL from the request origin when a schema wants an absolute URL.

## Fonts

`next/font` set CSS variables or class names. Check the CSS: if no rule
reads them, drop the import. Otherwise self-host the files under `public/`
and declare `@font-face` in the global stylesheet, with the same variable
names.

## next.config keys

- `images`: no optimizer; the compat `Image` renders `<img>`.
- `reactCompiler`: Bun's build has no Babel step; the app runs without the
  compiler (a performance change only).
- `basePath`, `assetPrefix`: drop with the base path (M14) unless the app
  must live under a prefix; `ReactApplication.setBasename()` exists but was
  not tried by the kit.
- `env`: values inlined in the client: see M14 in [mapping.md](mapping.md).
- `redirects`, `rewrites`, `headers`: an `http()` middleware answering the
  redirect, calling the target or setting the headers. Not automated.
- `output`, `transpilePackages`, `serverExternalPackages`, `experimental`,
  `poweredByHeader`, `logging`, `devIndicators`, `typescript`, `eslint`:
  dropped.

## Content Security Policy (F12)

Pages get a nonce-based CSP from the React plugin that blocks inline
scripts injected by libraries (theme bootstrapping), third-party script
hosts, image hosts and `data:` fonts. Neither `http()` nor `react()`
options change it (`react({ securityHeaders: false })` drops every security
header). Workaround: the app's middleware replaces the header of HTML
responses with a policy that allows what the app loads, after `next()`.
Remove it when the renderer takes CSP options.
