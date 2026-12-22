// The server action became an endpoint under src/api/actions/.
import { callAction } from '@/lib/call-action';
import type { Suggestion } from '@/lib/db/schema';

export function getSuggestions({ documentId }: { documentId: string }) {
  return callAction<Suggestion[]>('get-suggestions', { documentId });
}
