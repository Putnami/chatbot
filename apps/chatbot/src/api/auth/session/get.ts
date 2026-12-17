import { endpoint } from "@putnami/application";
import { auth } from "@/lib/auth/server";

/** The session of the request, as GET /api/auth/session of next-auth. */
export default endpoint().handle(async () => (await auth()) ?? {});
