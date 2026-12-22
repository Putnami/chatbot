// In place of @vercel/functions: the client IP and the geo headers a proxy sets.
export type Geo = {
  city?: string;
  country?: string;
  latitude?: string;
  longitude?: string;
};

export function ipAddress(request: Request): string | undefined {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || undefined;
}

export function geolocation(request: Request): Geo {
  const header = (name: string) => {
    const value = request.headers.get(name);
    return value ? decodeURIComponent(value) : undefined;
  };
  return {
    city: header('x-vercel-ip-city'),
    country: header('x-vercel-ip-country'),
    latitude: header('x-vercel-ip-latitude'),
    longitude: header('x-vercel-ip-longitude'),
  };
}
