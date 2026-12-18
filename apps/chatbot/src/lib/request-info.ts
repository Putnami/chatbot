// Replaces @vercel/functions: the client IP and geolocation of a request,
// read from the proxy headers when a proxy sets them.
export type Geo = {
  city?: string;
  country?: string;
  latitude?: string;
  longitude?: string;
};

export function ipAddress(request: Request): string | undefined {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || undefined;
}

export function geolocation(request: Request): Geo {
  const header = (name: string) => {
    const value = request.headers.get(name);
    return value ? decodeURIComponent(value) : undefined;
  };
  return {
    city: header("x-vercel-ip-city"),
    country: header("x-vercel-ip-country"),
    latitude: header("x-vercel-ip-latitude"),
    longitude: header("x-vercel-ip-longitude"),
  };
}
