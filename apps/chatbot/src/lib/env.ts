// `process.env` where it exists: Next.js inlined `process.env.*` in client
// bundles; the client bundle of Putnami has no `process`, so client code reads
// an empty environment (server-only variables were never in it anyway).
export const env: Record<string, string | undefined> =
  typeof process === "undefined" ? {} : process.env;
