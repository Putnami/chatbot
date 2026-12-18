import { loader } from "@putnami/web";
import { auth } from "@/lib/auth";

// The session the root layout hands to the client (next-auth's SessionProvider).
export default loader(async () => {
  const session = await auth();
  return { user: session?.user ?? null };
});
