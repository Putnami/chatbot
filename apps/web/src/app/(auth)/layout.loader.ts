import { redirect } from "@putnami/application";
import { loader } from "@putnami/web";
import { auth } from "@/lib/auth";
import { guestRegex } from "@/lib/constants";

// The middleware sends a signed-in user away from /login and /register on a
// page load; this loader does the same on a client navigation or a
// revalidation, whose data requests the middleware lets through.
export default loader(async () => {
  const session = await auth();
  if (session && !guestRegex.test(session.user.email ?? "")) {
    redirect("/");
  }
  return {};
});
