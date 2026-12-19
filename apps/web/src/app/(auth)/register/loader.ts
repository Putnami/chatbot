import { redirect } from "@putnami/application";
import { loader } from "@putnami/web";
import { auth } from "@/lib/auth";
import { guestRegex } from "@/lib/constants";

// The middleware's redirect of a signed-in user, here too: the revalidation
// that follows a login skips the middleware.
export default loader(async () => {
  const session = await auth();
  if (session && !guestRegex.test(session.user.email ?? "")) {
    throw redirect("/", 307);
  }
  return {};
});
