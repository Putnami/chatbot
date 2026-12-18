// The Next.js app read AUTH_SECRET; Putnami sessions read session.cookieSecret
// from configuration, which no environment variable names. Hand AUTH_SECRET
// over through CONFIG_DATA, unless the deployment already sets it.
const authSecret = process.env.AUTH_SECRET;
if (authSecret && !process.env.CONFIG_DATA) {
  process.env.CONFIG_DATA = `session:\n  cookieSecret: ${JSON.stringify(authSecret)}\n`;
}
