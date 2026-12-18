// Server-side session of the app, on the cookie sessions of Putnami
// (`session.cookieSecret` in conf/), in place of next-auth.
import {
  deleteSession,
  setSession,
  // A read of the request's session, not a React hook.
  useSession as readSession,
} from "@putnami/application";
import { compare } from "bcrypt-ts";
import { DUMMY_PASSWORD } from "@/lib/constants";
import { createGuestUser, getUser } from "@/lib/db/queries";
import type { Session, SessionUser } from "./types";

export type { Session, SessionUser, UserType } from "./types";

const SESSION_USER = "user";

/** The session of the current request, or null; the `auth()` of next-auth. */
export function auth(): Promise<Session | null> {
  const user = readSession<SessionUser>(SESSION_USER);
  return Promise.resolve(user ? { user } : null);
}

export function signInAs(user: SessionUser) {
  setSession(SESSION_USER, user);
}

export function signOut() {
  deleteSession(SESSION_USER);
}

/** Checks credentials; the `authorize` of the next-auth credentials provider. */
export async function authorizeCredentials(
  email: string,
  password: string
): Promise<SessionUser | null> {
  const users = await getUser(email);

  if (users.length === 0) {
    await compare(password, DUMMY_PASSWORD);
    return null;
  }

  const [user] = users;

  if (!user.password) {
    await compare(password, DUMMY_PASSWORD);
    return null;
  }

  const passwordsMatch = await compare(password, user.password);

  if (!passwordsMatch) {
    return null;
  }

  return { email: user.email, id: user.id, type: "regular" };
}

/** Creates a guest user and signs it in; the guest provider of next-auth. */
export async function signInGuest(): Promise<SessionUser> {
  const [guestUser] = await createGuestUser();
  const user: SessionUser = {
    email: guestUser.email,
    id: guestUser.id,
    type: "guest",
  };
  signInAs(user);
  return user;
}
