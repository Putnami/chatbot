import { deleteSessionAll, setSession, useSession } from "@putnami/application";
import { compare } from "bcrypt-ts";
import { DUMMY_PASSWORD } from "@/lib/constants";
import { createGuestUser, getUser } from "@/lib/db/queries";

export type UserType = "guest" | "regular";

export type SessionUser = {
  id: string;
  email: string;
  type: UserType;
};

export type Session = {
  user: SessionUser;
};

/** The session of the current request, as next-auth's `auth()` answered it. */
export function auth(): Promise<Session | null> {
  // useSession of @putnami/application reads the request's session: not a React hook.
  // biome-ignore lint/correctness/useHookAtTopLevel: not a React hook
  const user = useSession<SessionUser>("user");
  return Promise.resolve(user ? { user } : null);
}

/** The credentials check of the former next-auth Credentials provider. */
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

export async function signInGuest(): Promise<SessionUser> {
  const [guestUser] = await createGuestUser();
  const user: SessionUser = {
    email: guestUser.email,
    id: guestUser.id,
    type: "guest",
  };
  setSession("user", user);
  return user;
}

export function signInUser(user: SessionUser) {
  setSession("user", user);
}

export function signOut() {
  deleteSessionAll();
}
