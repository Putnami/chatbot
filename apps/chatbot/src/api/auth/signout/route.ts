import { endpoint } from "@putnami/application";
import { signOut } from "@/lib/auth";

// next-auth's signOut(): ends the session; the middleware then gives the
// visitor a new guest session on the next page.
export const POST = endpoint().handle(() => {
  signOut();
  return Response.json({ ok: true });
});
