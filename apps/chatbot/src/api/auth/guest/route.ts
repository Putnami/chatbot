import { endpoint, redirect } from "@putnami/application";
import { auth, signInGuest } from "@/lib/auth";

export const GET = endpoint().handle(async (ctx) => {
  const { searchParams } = new URL(ctx.req.url);
  const rawRedirect = searchParams.get("redirectUrl") || "/";
  const redirectUrl =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//")
      ? rawRedirect
      : "/";

  const session = await auth();

  if (session) {
    return redirect("/");
  }

  await signInGuest();
  return redirect(redirectUrl);
});
