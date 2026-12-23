import { endpoint, redirect } from "@putnami/application";
import { auth, signInGuest } from "@/lib/auth";

export async function handleGET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawRedirect = searchParams.get("redirectUrl") || "/";
  const redirectUrl =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//")
      ? rawRedirect
      : "/";

  const session = await auth();

  if (session) {
    redirect("/", 307);
  }

  await signInGuest();
  redirect(redirectUrl, 307);
}

export const GET = endpoint().handle((ctx) => handleGET(ctx.req));
