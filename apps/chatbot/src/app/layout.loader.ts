import { loader } from "@putnami/web";
import { getSessionFromRequest } from "@/lib/auth/session";

// The session for the whole app (was the SessionProvider of next-auth).
export default loader((ctx) => ({ session: getSessionFromRequest(ctx.req) }));
