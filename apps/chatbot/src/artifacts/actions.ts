// Client stub of the artifact server action (src/server/artifact-actions.ts).
import { callServerAction } from "@/lib/actions/call";
import type { Suggestion } from "@/lib/db/schema";

export function getSuggestions(args: { documentId: string }) {
  return callServerAction<Suggestion[]>("get-suggestions", args);
}
