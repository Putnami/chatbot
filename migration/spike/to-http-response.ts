import { HttpResponse } from '@putnami/application';

/** Adapts a Fetch API Response (as the AI SDK returns) to a Putnami HttpResponse, keeping its body stream. */
export function toHttpResponse(res: Response): HttpResponse {
  const headers: [string, string][] = [];
  res.headers.forEach((value, key) => headers.push([key, value]));
  return new HttpResponse(res.body ?? undefined, { status: res.status, statusText: res.statusText, headers });
}
