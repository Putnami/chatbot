import { endpoint } from '@putnami/application';
import { auth } from '@/lib/auth';

// The session the client's useSession().update() reads: next-auth's /api/auth/session.
export const GET = endpoint().handle(async () => Response.json(await auth()));
