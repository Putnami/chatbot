import { fetchHandler } from "@/lib/http/fetch-handler";
export const GET = fetchHandler(
  async () => new Response(null, { status: 204 })
);
