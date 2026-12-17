import { endpoint } from "@putnami/application";
import { signOut } from "@/lib/auth/server";

export default endpoint().handle(() => {
  signOut();
  return { ok: true };
});
