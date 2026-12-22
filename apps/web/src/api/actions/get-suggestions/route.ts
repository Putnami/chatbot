import { endpoint } from '@putnami/application';
import { auth } from '@/lib/auth';
import { getDocumentById, getSuggestionsByDocumentId } from '@/lib/db/queries';

// The getSuggestions server action of artifacts/actions.ts.
export const POST = endpoint().handle(async (ctx) => {
  const [{ documentId }] = (await ctx.req.json()) as [{ documentId: string }];
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json([]);
  }

  const document = await getDocumentById({ id: documentId });
  if (!document || document.userId !== session.user.id) {
    return Response.json([]);
  }

  const suggestions = await getSuggestionsByDocumentId({ documentId });
  return Response.json(suggestions ?? []);
});
