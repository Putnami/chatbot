import { getSessionFromRequest } from "@/lib/auth/session";
import { route } from "@/lib/next-compat/route";

// Was GET /api/auth/session of next-auth, read by `useSession()`.
export default route((request) =>
  Response.json(getSessionFromRequest(request) ?? {})
);
