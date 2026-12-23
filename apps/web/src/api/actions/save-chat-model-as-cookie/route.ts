import { endpoint } from "@putnami/application";

// The `saveChatModelAsCookie` server action, as an endpoint.
export const POST = endpoint().handle(async (ctx) => {
  const [model] = (await ctx.req.json()) as [string];
  return new Response(null, {
    headers: {
      "set-cookie": `chat-model=${encodeURIComponent(model)}; Path=/; SameSite=Lax`,
    },
    status: 204,
  });
});
