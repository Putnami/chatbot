import { callAction } from "@/lib/actions/call";
import type { Suggestion } from "@/lib/db/schema";

export function getSuggestions({ documentId }: { documentId: string }) {
  return callAction<Suggestion[]>("get-suggestions", [{ documentId }]);
}
