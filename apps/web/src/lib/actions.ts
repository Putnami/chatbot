/** Calls the endpoint a server action became, with its arguments as a JSON array. */
export async function callAction<T>(
  name: string,
  ...args: unknown[]
): Promise<T> {
  const response = await fetch(`/api/actions/${name}`, {
    body: JSON.stringify(args),
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
  if (!response.ok) {
    throw new Error(await response.text());
  }
  return (await response.json()) as T;
}
