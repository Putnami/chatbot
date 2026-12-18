import { route } from "@/lib/next-compat/route";

function getHandler() {
  return new Response(null, { status: 204 });
}

export const GET = route(getHandler);
