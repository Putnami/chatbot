import { createHmac, timingSafeEqual } from "node:crypto";
import type { Session, SessionUser } from "./types";

// A signed session cookie: base64url(JSON payload) + "." + HMAC-SHA256.
// It replaces the JWT session of next-auth for credentials and guests.

export const SESSION_COOKIE = "chatbot.session";
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value) {
    throw new Error("AUTH_SECRET is not set");
  }
  return value;
}

function sign(data: string) {
  return createHmac("sha256", secret()).update(data).digest("base64url");
}

export function encodeSession(user: SessionUser) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS;
  const data = Buffer.from(JSON.stringify({ exp, user })).toString("base64url");
  return `${data}.${sign(data)}`;
}

export function decodeSession(token: string | undefined): Session | null {
  if (!token) {
    return null;
  }
  const [data, signature] = token.split(".");
  if (!data || !signature) {
    return null;
  }
  const expected = Buffer.from(sign(data));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(data, "base64url").toString()) as {
      exp: number;
      user: SessionUser;
    };
    if (!payload.user?.id || payload.exp * 1000 < Date.now()) {
      return null;
    }
    return {
      expires: new Date(payload.exp * 1000).toISOString(),
      user: payload.user,
    };
  } catch {
    return null;
  }
}

export function readCookie(header: string | null, name: string) {
  if (!header) {
    return;
  }
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      return decodeURIComponent(rest.join("="));
    }
  }
}

export function getSessionFromRequest(request: Request): Session | null {
  return decodeSession(
    readCookie(request.headers.get("cookie"), SESSION_COOKIE)
  );
}

function secureFlag(request: Request) {
  const proto =
    request.headers.get("x-forwarded-proto") ??
    new URL(request.url).protocol.replace(":", "");
  return proto === "https" ? "; Secure" : "";
}

export function sessionCookie(request: Request, user: SessionUser) {
  return `${SESSION_COOKIE}=${encodeSession(user)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE_SECONDS}${secureFlag(request)}`;
}

export function clearSessionCookie(request: Request) {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag(request)}`;
}
