import { endpoint } from '@putnami/application';

export function handleGET() {
  return new Response(null, { status: 204 });
}

export const GET = endpoint().handle(() => handleGET());
