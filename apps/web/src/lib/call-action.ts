// Calls an endpoint that a server action became: the arguments are a JSON
// array, or the form when the last argument is a FormData.
export async function callAction<T>(name: string, ...args: unknown[]): Promise<T> {
  const last = args.at(-1);
  const response = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/api/actions/${name}`, {
    body: last instanceof FormData ? last : JSON.stringify(args),
    headers: last instanceof FormData ? undefined : { "content-type": "application/json" },
    method: "POST",
  });
  const result = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(result?.error ?? `Action ${name} failed`);
  }
  return result;
}
