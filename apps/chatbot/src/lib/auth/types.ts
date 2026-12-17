// The session shapes the app reads, client-safe (types only). They replace
// the `Session` and `User` types of next-auth, with the same fields.
export type UserType = "guest" | "regular";

export type SessionUser = {
  id: string;
  email: string;
  type: UserType;
  name?: string | null;
  image?: string | null;
};

export type User = SessionUser;

export type Session = {
  user: SessionUser;
};
