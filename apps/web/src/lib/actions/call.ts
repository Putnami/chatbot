// Server actions became POST endpoints under /api/actions; these helpers let
// the client modules keep the actions' names and signatures.
export async function callAction<T>(name: string, args: unknown[]): Promise<T> {
  const response = await fetch(`/api/actions/${name}`, {
    body: JSON.stringify(args),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  if (!response.ok) {
    throw new Error(`Action ${name} failed with status ${response.status}`);
  }
  return (await response.json()) as T;
}

export async function callFormAction<T>(
  name: string,
  formData: FormData
): Promise<T> {
  const response = await fetch(`/api/actions/${name}`, {
    body: formData,
    method: "POST",
  });
  return (await response.json()) as T;
}
