import { clearSessionCookie } from "@/lib/auth/session";
import { route } from "@/lib/next-compat/route";

// Was `signOut()` of next-auth.
export default route((request) =>
  Response.json(
    { status: "success" },
    { headers: { "set-cookie": clearSessionCookie(request) } }
  )
);
