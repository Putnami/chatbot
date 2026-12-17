// Serves a server action at POST /api/actions/<name>: the arguments come as
// JSON (or a form), the result goes back as JSON, a thrown error as a 500.
import { fetchHandler } from "@/lib/http/fetch-handler";

export function serverActionEndpoint<A, R>(action: (args: A) => Promise<R>) {
  return fetchHandler(async (request: Request) => {
    const contentType = request.headers.get("content-type") ?? "";
    const args = (
      contentType.includes("application/json")
        ? await request.json()
        : await request.formData()
    ) as A;
    try {
      return Response.json((await action(args)) ?? null);
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : "Action failed" },
        { status: 500 }
      );
    }
  });
}
