import { loader } from "@putnami/web";
import { auth } from "@/lib/auth";

// The session, for the SessionProvider of the root layout.
export default loader(async () => {
  const session = await auth();
  return { user: session?.user ?? null };
});
