import { loader } from "@putnami/web";
import { auth } from "@/lib/auth";

// The session the root layout's SessionProvider starts with.
export default loader(async () => {
  const session = await auth();
  return { user: session?.user ?? null };
});
