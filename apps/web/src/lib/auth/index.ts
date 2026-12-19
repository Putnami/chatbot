// next-auth replaced by Putnami cookie sessions: auth() keeps next-auth's
// async signature and { user } shape, so its call sites do not change.
import { deleteSessionAll, setSession, useSession } from "@putnami/application";
import { compare } from "bcrypt-ts";
import { DUMMY_PASSWORD } from "@/lib/constants";
import { createGuestUser, getUser } from "@/lib/db/queries";

export type UserType = "guest" | "regular";

export type User = {
  id: string;
  email?: string | null;
  type: UserType;
};

export type Session = { user: User };

const SESSION_KEY = "user";

export function auth(): Promise<Session | null> {
  // useSession of @putnami/application reads the request's session; it is
  // not a React hook.
  // biome-ignore lint/correctness/useHookAtTopLevel: not a React hook
  const user = useSession<User>(SESSION_KEY);
  return Promise.resolve(user ? { user } : null);
}

export function signInUser(user: User) {
  setSession(SESSION_KEY, { email: user.email, id: user.id, type: user.type });
}

export function signOut() {
  deleteSessionAll();
}

/** The body of the credentials provider's authorize(). */
export async function verifyCredentials(
  email: string,
  password: string
): Promise<User | null> {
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

/** The guest credentials provider: creates a guest user and signs it in. */
export async function signInGuest() {
  const [guestUser] = await createGuestUser();
  const user: User = {
    email: guestUser.email,
    id: guestUser.id,
    type: "guest",
  };
  signInUser(user);
  return user;
}
