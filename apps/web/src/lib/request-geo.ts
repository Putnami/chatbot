// In place of @vercel/functions: the client IP from x-forwarded-for and the
// geolocation from the same headers Vercel's edge sets, when a proxy sets them.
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
