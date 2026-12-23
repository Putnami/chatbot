// Cookie sessions of @putnami/application in place of next-auth: the same
// `auth()` signature and `{ user }` shape, so its call sites do not change.
import {
  deleteSessionAll,
  useSession as readSession,
  setSession,
} from "@putnami/application";
import { compare } from "bcrypt-ts";
import { DUMMY_PASSWORD } from "@/lib/constants";
import { createGuestUser, getUser } from "@/lib/db/queries";

export type UserType = "guest" | "regular";

export type SessionUser = {
  id: string;
  email?: string | null;
  name?: string | null;
  image?: string | null;
  type: UserType;
};

export type Session = {
  user: SessionUser;
};

export type User = SessionUser;

const SESSION_KEY = "user";

/** The signed-in user of the current request, or null. */
export function auth(): Promise<Session | null> {
  const user = readSession<SessionUser>(SESSION_KEY);
  return Promise.resolve(user ? { user } : null);
}

export function signInUser(user: SessionUser): void {
  setSession<SessionUser>(SESSION_KEY, {
    email: user.email ?? null,
    id: user.id,
    type: user.type,
  });
}

export function signOut(): void {
  deleteSessionAll();
}

/** The body of the credentials provider's `authorize()`. */
export async function verifyCredentials(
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

/** The guest provider: creates a guest user and signs it in. */
export async function signInGuest(): Promise<SessionUser> {
  const [guestUser] = await createGuestUser();
  const user: SessionUser = {
    email: guestUser.email,
    id: guestUser.id,
    type: "guest",
  };
  signInUser(user);
  return user;
}
