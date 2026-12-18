// The Next.js app sent no Content-Security-Policy. The default page policy of
// the React plugin blocks what the app loads: next-themes' inline script,
// Pyodide from jsDelivr, model logos from models.dev, data: fonts of KaTeX.
// This one allows them and keeps the rest of the default.
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https: http:",
  "font-src 'self' data:",
  "connect-src 'self' https://cdn.jsdelivr.net",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");
