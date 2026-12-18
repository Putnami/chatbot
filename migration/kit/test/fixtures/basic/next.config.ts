import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  basePath: process.env.BASE ?? "",
  env: { NEXT_PUBLIC_BASE_PATH: process.env.BASE ?? "" },
  images: { remotePatterns: [{ hostname: "cdn.example.com" }] },
  async rewrites() {
    return [{ source: "/old", destination: "/new" }];
  },
  someUnknownFlag: true,
};

export default nextConfig;
