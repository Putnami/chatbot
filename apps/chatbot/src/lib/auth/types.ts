export type UserType = "guest" | "regular";

export type SessionUser = {
  id: string;
  email?: string | null;
  type: UserType;
};

export type Session = {
  user: SessionUser;
  expires?: string;
};

/** The user shape the sidebar components read (was `User` of next-auth). */
export type User = {
  id?: string;
  email?: string | null;
  name?: string | null;
  image?: string | null;
};
