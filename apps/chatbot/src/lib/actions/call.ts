// Calls a server action through its endpoint, POST /api/actions/<name>: the
// client side of what `"use server"` did in Next.js. Arguments travel as
// JSON, or as the FormData itself; a failure rejects, as an action did.
export async function callServerAction<T>(
  name: string,
  body: unknown
): Promise<T> {
  const res = await fetch(`/api/actions/${name}`, {
    body: body instanceof FormData ? body : JSON.stringify(body ?? null),
    headers:
      body instanceof FormData
        ? undefined
        : { "content-type": "application/json" },
    method: "POST",
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(payload?.error ?? `Server action ${name} failed`);
  }
  return payload as T;
}
