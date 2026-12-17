import { endpoint } from '@putnami/application';
import { convertToModelMessages, createUIMessageStream, createUIMessageStreamResponse, streamText, type UIMessage } from 'ai';
import { chatModel } from '../../models.mock';
import { toHttpResponse } from '../../lib/to-http-response';

export default endpoint().handle(async (ctx) => {
  const { messages } = (await ctx.req.json()) as { messages: UIMessage[] };
  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const result = streamText({ model: chatModel, messages: await convertToModelMessages(messages) });
      writer.merge(result.toUIMessageStream());
    },
  });
  return toHttpResponse(createUIMessageStreamResponse({ stream }));
});
