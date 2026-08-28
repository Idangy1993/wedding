import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // 5 MB files plus multipart wrapping.
      bodySizeLimit: "6mb",
    },
  },
};

export default nextConfig;
