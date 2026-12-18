# The oracle

The oracle is the set of tests that decides whether the migration is done:
the app's own end-to-end tests plus characterization tests written for the
migration, green against the Next.js app before the first change.

## Writing characterization tests

- Reach the app through HTTP and the browser only: no import of app code
  (it moves), no Next.js internals, no cookie names, no exact redirect
  status (any 3xx is a redirect) and no host in `Location` (compare path and
  query).
- Cover what the inventory lists: one test per route handler and method
  (status, content type, body shape, auth refusal), per page (renders, its
  main interaction), per server action (through the UI that calls it), the
  middleware's redirects, uploads and their size limits, streams (the
  client renders the whole stream, not just the first chunk).
- Read the database only to set up what no route can create.
- Pin what a user sees, not what the code does: when a Next.js behavior is
  invisible (a toast never mounted), pin the visible outcome.
- Make the server command configurable (`E2E_SERVER_COMMAND`) so that the
  same suite runs against `next dev` and against the Putnami executable.
- Stand in for external services (blob storage, model providers) with local
  fakes or mocks, so the suite runs without accounts.

## Running it

- Against Next.js: from a clean `.next` (a killed Turbopack dev server can
  leave a cache that hangs every request, F4).
- Against Putnami: the production executable
  (`putnami build --projects <name> --types --compile`), started from the
  project folder with `NODE_ENV=production`. Run it three times in a row:
  hydration races (F15) fail one run in two.
- A test may change only when it pins a duration or an implementation detail
  no user sees; log the change and why.
