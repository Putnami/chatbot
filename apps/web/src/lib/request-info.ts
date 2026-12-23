// The request details @vercel/functions read from Vercel's headers, read
// from the standard forwarding headers and the same geo headers.
export type Geo = {
  city?: string;
  country?: string;
  latitude?: string;
  longitude?: string;
};

export function ipAddress(request: Request): string | undefined {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || undefined;
  }
  return request.headers.get("x-real-ip") ?? undefined;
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
