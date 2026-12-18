import type { Suggestion } from "@/lib/db/schema";

// The former `getSuggestions` server action: the document's suggestions, or
// none when the visitor does not own it.
export async function getSuggestions({
  documentId,
}: {
  documentId: string;
}): Promise<Suggestion[]> {
  const response = await fetch(
    `/api/suggestions?documentId=${encodeURIComponent(documentId)}`
  );
  if (!response.ok) {
    return [];
  }
  return (await response.json()) as Suggestion[];
}
