// Replaces `fetch(url, { next: { revalidate } })`, the Next.js data cache:
// a GET whose successful body is kept in memory for `revalidate` seconds.

type Entry = {
  body: ArrayBuffer;
  expires: number;
  headers: [string, string][];
  status: number;
};

const cache = new Map<string, Entry>();

export async function cachedFetch(url: string, revalidate: number) {
  const hit = cache.get(url);
  if (hit && hit.expires > Date.now()) {
    return new Response(hit.body.slice(0), {
      headers: hit.headers,
      status: hit.status,
    });
  }
  const response = await fetch(url);
  if (!response.ok) {
    return response;
  }
  const body = await response.arrayBuffer();
  const entry: Entry = {
    body,
    expires: Date.now() + revalidate * 1000,
    headers: [...response.headers.entries()],
    status: response.status,
  };
  cache.set(url, entry);
  return new Response(body.slice(0), {
    headers: entry.headers,
    status: entry.status,
  });
}
