// The Next.js app signed its sessions with AUTH_SECRET, any string (the docs
// suggest `openssl rand -base64 32`). The cookie sessions of Putnami need a
// 64-character hex key: derive it from AUTH_SECRET unless it is set.
import { createHash } from "node:crypto";

const authSecret = process.env.AUTH_SECRET;
if (!process.env.SESSION_COOKIE_SECRET && authSecret) {
  process.env.SESSION_COOKIE_SECRET = createHash("sha256")
    .update(authSecret)
    .digest("hex");
}
