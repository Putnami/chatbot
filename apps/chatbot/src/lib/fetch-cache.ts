// Next.js cached `fetch(url, { next: { revalidate } })` answers in its data
// cache. Outside Next.js, keep the body of a successful GET in memory for the
// same number of seconds.
const cache = new Map<
  string,
  { body: string; expiresAt: number; status: number }
>();

export async function fetchWithRevalidate(
  url: string,
  revalidateSeconds: number
): Promise<Response> {
  const cached = cache.get(url);
  if (cached && cached.expiresAt > Date.now()) {
    return new Response(cached.body, { status: cached.status });
  }
  const response = await fetch(url);
  const body = await response.text();
  if (response.ok) {
    cache.set(url, {
      body,
      expiresAt: Date.now() + revalidateSeconds * 1000,
      status: response.status,
    });
  }
  return new Response(body, { status: response.status });
}
