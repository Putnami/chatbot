// Formerly a "use server" module: same name and signature, over an endpoint.
import type { Suggestion } from "@/lib/db/schema";

export async function getSuggestions({
  documentId,
}: {
  documentId: string;
}): Promise<Suggestion[]> {
  const response = await fetch("/api/actions/get-suggestions", {
    body: JSON.stringify([{ documentId }]),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  return (await response.json()) as Suggestion[];
}
