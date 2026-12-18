import { auth, signInGuest } from "@/lib/auth/server";
import { fetchHandler } from "@/lib/http/fetch-handler";

function redirectTo(location: string) {
  return new Response(null, { headers: { location }, status: 307 });
}

export const GET = fetchHandler(async (request: Request) => {
  const { searchParams } = new URL(request.url);
  const rawRedirect = searchParams.get("redirectUrl") || "/";
  const redirectUrl =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//")
      ? rawRedirect
      : "/";

  const session = await auth();

  if (session) {
    return redirectTo("/");
  }

  await signInGuest();
  return redirectTo(redirectUrl);
});
