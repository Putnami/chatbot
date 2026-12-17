import { fetchHandler } from "@/lib/http/fetch-handler";
export const GET = fetchHandler(async () => {
  return new Response(null, { status: 204 });
});
