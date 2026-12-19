import { endpoint } from "@putnami/application";
import { toHttpResponse } from "@/lib/http-response";

function handleGET() {
  return new Response(null, { status: 204 });
}

export const GET = endpoint().handle(async () =>
  toHttpResponse(await handleGET())
);
