import { useEffect, useState } from "react";

/** False on the server and until the first client effect runs. */
export function useHydrated() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);
  return hydrated;
}
