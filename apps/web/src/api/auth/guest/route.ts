import { endpoint, redirect } from "@putnami/application";
import { auth, signInGuest } from "@/lib/auth";

export async function handleGET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawRedirect = searchParams.get("redirectUrl") || "/";
  const redirectUrl =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//")
      ? rawRedirect
      : "/";

  if (await auth()) {
    return redirect("/", 307);
  }

  await signInGuest();
  return redirect(redirectUrl, 307);
}

export const GET = endpoint().handle((ctx) => handleGET(ctx.req));
