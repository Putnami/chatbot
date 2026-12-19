import { HttpResponse } from "@putnami/application";

// Putnami gap: in this release an endpoint that returns a Fetch Response
// answers it serialized as JSON ({}). Hand it over as an HttpResponse, its
// body (a stream included), status and headers unchanged.
export function toHttpResponse(response: Response | HttpResponse) {
  if (response instanceof HttpResponse) {
    return response;
  }
  return new HttpResponse(response.body ?? undefined, {
    headers: Object.fromEntries(response.headers.entries()),
    status: response.status,
    statusText: response.statusText,
  });
}
