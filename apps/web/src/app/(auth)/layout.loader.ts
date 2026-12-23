import { redirect } from "@putnami/application";
import { loader } from "@putnami/web";
import { auth } from "@/lib/auth";
import { guestRegex } from "@/lib/constants";

// The middleware sends a signed-in regular user away from /login and
// /register on a page load; this keeps it so after a revalidation, which
// the login and register pages run once the user signs in.
export default loader(async () => {
  const session = await auth();
  if (session && !guestRegex.test(session.user.email ?? "")) {
    redirect("/");
  }
  return {};
});
