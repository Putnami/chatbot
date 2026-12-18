import { tryContext } from "@putnami/runtime";
import { compare } from "bcrypt-ts";
import { DUMMY_PASSWORD } from "@/lib/constants";
import { getUser } from "@/lib/db/queries";
import { getSessionFromRequest } from "./session";
import type { Session, SessionUser } from "./types";

/** The session of the current request (was `auth()` of next-auth). */
export function auth(): Promise<Session | null> {
  const ctx = tryContext<{ req?: Request }>();
  if (!ctx?.req) {
    return Promise.resolve(null);
  }
  return Promise.resolve(getSessionFromRequest(ctx.req));
}

/** Checks credentials; the user to put in the session, or null. */
export async function authorizeCredentials(
  email: string,
  password: string
): Promise<SessionUser | null> {
  const users = await getUser(email);
  const [user] = users;
  if (!user?.password) {
    await compare(password, DUMMY_PASSWORD);
    return null;
  }
  const passwordsMatch = await compare(password, user.password);
  if (!passwordsMatch) {
    return null;
  }
  return { email: user.email, id: user.id, type: "regular" };
}
