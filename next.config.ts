import type { NextConfig } from "next";
import path from "node:path";

const apiUrl = process.env.NEXT_PUBLIC_API_URL && /^https?:\/\//.test(process.env.NEXT_PUBLIC_API_URL) ? new URL(process.env.NEXT_PUBLIC_API_URL) : null;
const apiProtocol: "http" | "https" = apiUrl?.protocol === "http:" ? "http" : "https";

const nextConfig: NextConfig = {
  turbopack: { root: path.resolve(__dirname) },
  images: {
    remotePatterns: [
      ...(apiUrl && ["http:", "https:"].includes(apiUrl.protocol) ? [{ protocol: apiProtocol, hostname: apiUrl.hostname, port: apiUrl.port, pathname: "/uploads/**" }] : []),
      {
        protocol: "http",
        hostname: "localhost",
        port: "3333",
        pathname: "/uploads/**",
      },
      {
        protocol: "https",
        hostname: "api.hmnfrutas.com.br",
        pathname: "/uploads/**",
      },
    ],
  },
};

export default nextConfig;
