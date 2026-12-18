import { endpoint } from "@putnami/application";
function handleGET() {
  return new Response(null, { status: 204 });
}

export const GET = endpoint().handle((ctx) => handleGET());
