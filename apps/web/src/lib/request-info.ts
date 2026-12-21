// Replaces geolocation() and ipAddress() of @vercel/functions: the same
// values, read from the forwarding and geo headers a proxy sets.
export type Geo = {
  city?: string;
  country?: string;
  countryRegion?: string;
  flag?: string;
  latitude?: string;
  longitude?: string;
  postalCode?: string;
  region?: string;
};

function header(request: Request, name: string): string | undefined {
  const value = request.headers.get(name);
  return value ? decodeURIComponent(value) : undefined;
}

export function geolocation(request: Request): Geo {
  return {
    city: header(request, "x-vercel-ip-city"),
    country: header(request, "x-vercel-ip-country"),
    countryRegion: header(request, "x-vercel-ip-country-region"),
    latitude: header(request, "x-vercel-ip-latitude"),
    longitude: header(request, "x-vercel-ip-longitude"),
    postalCode: header(request, "x-vercel-ip-postal-code"),
  };
}

export function ipAddress(request: Request): string | undefined {
  return (
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    undefined
  );
}
