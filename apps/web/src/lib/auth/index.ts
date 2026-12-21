import {
  deleteSessionAll,
  SessionConfig,
  setSession,
  useSession,
} from "@putnami/application";
import { configToken } from "@putnami/runtime";
import { compare } from "bcrypt-ts";
import { DUMMY_PASSWORD } from "@/lib/constants";
import { createGuestUser, getUser } from "@/lib/db/queries";

// Declares the `session` config block, which no plugin of this app declares.
configToken(SessionConfig);

export type UserType = "guest" | "regular";

export type User = {
  id: string;
  email?: string | null;
  name?: string | null;
  image?: string | null;
  type: UserType;
};

export type Session = {
  user: User;
};

const SESSION_KEY = "user";

/** The current session, with next-auth's shape, or null. */
export function auth(): Promise<Session | null> {
  // biome-ignore lint/correctness/useHookAtTopLevel: useSession of @putnami/application reads the request's session; it is no React hook.
  const user = useSession<User>(SESSION_KEY);
  return Promise.resolve(user ? { user } : null);
}

export function signInUser(user: User): void {
  setSession(SESSION_KEY, {
    email: user.email ?? null,
    id: user.id,
    type: user.type,
  });
}

export function signOut(): void {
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

/** The guest provider: creates a guest user and signs it in. */
export async function signInGuest(): Promise<User> {
  const [guestUser] = await createGuestUser();
  const user: User = {
    email: guestUser.email,
    id: guestUser.id,
    type: "guest",
  };
  signInUser(user);
  return user;
}
