// Server side of the app's auth: Putnami cookie sessions in place of next-auth,
// with next-auth's `auth()` signature and `{ user }` shape.
import { deleteSessionAll, setSession, useSession } from '@putnami/application';
import { compare } from 'bcrypt-ts';
import { DUMMY_PASSWORD } from '@/lib/constants';
import { createGuestUser, getUser } from '@/lib/db/queries';

export type UserType = 'guest' | 'regular';

export type User = {
  id: string;
  email?: string | null;
  name?: string | null;
  image?: string | null;
  type: UserType;
};

export type Session = { user: User; expires?: string };

export function auth(): Promise<Session | null> {
  const user = useSession<User>('user');
  return Promise.resolve(user ? { user } : null);
}

export function signInUser(user: User) {
  setSession('user', { email: user.email ?? null, id: user.id, type: user.type });
}

export function signOut() {
  deleteSessionAll();
}

/** The credentials provider's authorize(): the user, or null. */
export async function verifyCredentials(email: string, password: string): Promise<User | null> {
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

  return { email: user.email, id: user.id, type: 'regular' };
}

/** The guest provider: creates a guest user and signs it in. */
export async function signInGuest(): Promise<User> {
  const [guestUser] = await createGuestUser();
  const user: User = { email: guestUser.email, id: guestUser.id, type: 'guest' };
  signInUser(user);
  return user;
}
