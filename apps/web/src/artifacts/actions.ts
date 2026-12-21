// Client stub of the former server action: it calls the endpoint under
// src/api/actions/ that holds the action's body.
import { callAction } from "@/lib/actions";
import type { Suggestion } from "@/lib/db/schema";

export function getSuggestions({
  documentId,
}: {
  documentId: string;
}): Promise<Suggestion[]> {
  return callAction<Suggestion[]>("get-suggestions", { documentId });
}
