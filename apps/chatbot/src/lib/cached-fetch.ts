// The data cache of Next.js for `fetch(url, { next: { revalidate } })`: a GET
// answer is kept in memory for `revalidate` seconds, a failed one is not.
const cache = new Map<
  string,
  { expires: number; response: Promise<Response> }
>();

export async function fetchWithRevalidate(
  url: string,
  revalidateSeconds: number
): Promise<Response> {
  const now = Date.now();
  const hit = cache.get(url);
  if (hit && hit.expires > now) {
    return (await hit.response).clone();
  }
  const response = fetch(url);
  cache.set(url, { expires: now + revalidateSeconds * 1000, response });
  try {
    const res = await response;
    if (!res.ok) {
      cache.delete(url);
    }
    return res.clone();
  } catch (error) {
    cache.delete(url);
    throw error;
  }
}
