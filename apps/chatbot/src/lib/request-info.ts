// Replaces `geolocation` and `ipAddress` of @vercel/functions, which read
// Vercel's edge headers. Outside Vercel, the geolocation is unknown unless a
// proxy sets the same headers; the IP comes from the usual forwarding header.

export type Geo = {
  city?: string;
  country?: string;
  latitude?: string;
  longitude?: string;
};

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

export function ipAddress(request: Request): string | undefined {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    undefined
  );
}
