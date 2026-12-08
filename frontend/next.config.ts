import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(process.env.BRIEFREADY_STATIC_EXPORT === "1" && { output: "export" }),
};

export default nextConfig;
