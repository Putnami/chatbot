import { endpoint } from "@putnami/application";
import { auth } from "@/lib/auth";

export const GET = endpoint().handle(async () => {
  const session = await auth();
  return session ? { user: session.user } : {};
});
