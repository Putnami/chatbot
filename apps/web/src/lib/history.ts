// Next.js followed the history.pushState and replaceState calls the app makes
// itself; the router of @putnami/web follows popstate events, as those of a
// back or forward step. A call of the app that changes the URL emits one, with
// the state it passed under a key of its own, as the router keys its entries.
if (typeof window !== "undefined") {
  const patched = window as Window & { __appHistoryFollowed?: boolean };
  if (!patched.__appHistoryFollowed) {
    patched.__appHistoryFollowed = true;
    const keyOf = (state: unknown) =>
      typeof state === "object" && state !== null && "key" in state
        ? state.key
        : undefined;
    for (const method of ["pushState", "replaceState"] as const) {
      const original = window.history[method].bind(window.history);
      window.history[method] = (
        state: unknown,
        unused: string,
        url?: string | URL | null
      ) => {
        const key = keyOf(state);
        const before = window.location.href;
        // the router gives each entry a new key; a copy of history.state holds the current one
        if (
          (key !== undefined && key !== keyOf(window.history.state)) ||
          url === undefined ||
          url === null
        ) {
          original(state, unused, url);
          return;
        }
        if (new URL(url, before).href === before) {
          original(state, unused, url);
          return;
        }
        const entry = {
          ...(typeof state === "object" ? state : {}),
          key: Math.random().toString(36).slice(2, 10),
        };
        original(entry, unused, url);
        window.dispatchEvent(new PopStateEvent("popstate", { state: entry }));
      };
    }
  }
}

export {};
