import { getSessionFromRequest, sessionCookie } from "@/lib/auth/session";
import { createGuestUser } from "@/lib/db/queries";
import { route } from "@/lib/next-compat/route";

// Was app/(auth)/api/auth/guest/route.ts with `signIn("guest")` of next-auth.
export default route(async (request) => {
  const { searchParams } = new URL(request.url);
  const rawRedirect = searchParams.get("redirectUrl") || "/";
  const redirectUrl =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//")
      ? rawRedirect
      : "/";

  if (getSessionFromRequest(request)) {
    return new Response(null, { headers: { location: "/" }, status: 307 });
  }

  const [guestUser] = await createGuestUser();
  const headers = new Headers({ location: redirectUrl });
  headers.append(
    "set-cookie",
    sessionCookie(request, {
      email: guestUser.email,
      id: guestUser.id,
      type: "guest",
    })
  );
  return new Response(null, { headers, status: 307 });
});
