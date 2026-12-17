// What @vercel/functions read from the request: the client IP and its
// location, from the headers a proxy (Vercel or another) sets.
export function ipAddress(request: Request): string | undefined {
  const forwarded = request.headers.get("x-forwarded-for");
  return (
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    undefined
  );
}

function header(request: Request, name: string) {
  const value = request.headers.get(name);
  return value ? decodeURIComponent(value) : undefined;
}

export function geolocation(request: Request) {
  return {
    city: header(request, "x-vercel-ip-city"),
    country: header(request, "x-vercel-ip-country"),
    latitude: header(request, "x-vercel-ip-latitude"),
    longitude: header(request, "x-vercel-ip-longitude"),
  };
}
