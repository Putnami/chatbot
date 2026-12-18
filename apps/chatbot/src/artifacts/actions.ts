import type { Suggestion } from "@/lib/db/schema";

// Was a server action; the same rules are served by GET /api/suggestions
// (only the document's owner gets its suggestions).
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
  return (await response.json()) ?? [];
}
