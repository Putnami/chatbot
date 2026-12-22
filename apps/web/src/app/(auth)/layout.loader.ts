import { loader } from "@putnami/web";
import { redirect } from "@putnami/application";
import { auth } from "@/lib/auth";
import { guestRegex } from "@/lib/constants";

// The middleware sends a signed-in user home from /login and /register on a
// page load; a client navigation or a revalidation reaches this loader instead.
export default loader(async () => {
  const session = await auth();
  if (session && !guestRegex.test(session.user.email ?? "")) {
    redirect(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`, 307);
  }
  return {};
});
