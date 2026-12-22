import { endpoint } from '@putnami/application';
import { signOut } from '@/lib/auth';

export const POST = endpoint().handle(() => {
  signOut();
  return Response.json({ ok: true });
});
