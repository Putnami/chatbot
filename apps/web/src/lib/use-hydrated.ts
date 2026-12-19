import { useEffect, useState } from "react";

// The chat input focuses itself 100 ms after it mounts. Under Next.js that
// happened before the window load event; here hydration ends after it, so
// the page takes input only once that focus has moved, or it would close a
// popover opened in between.
const SETTLE_MS = 150;

/** False on the server, and until the page settled after hydration. */
export function useHydrated({ settle = false }: { settle?: boolean } = {}) {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    if (!settle) {
      setHydrated(true);
      return;
    }
    const timer = setTimeout(() => setHydrated(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [settle]);
  return hydrated;
}
