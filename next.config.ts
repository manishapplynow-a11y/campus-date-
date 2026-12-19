import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Allow LAN / tunnel hostnames to hit the dev server (Cloudflare Tunnel, phones on Wi-Fi)
  allowedDevOrigins: ["*.trycloudflare.com", "localhost", "127.0.0.1"],
  serverExternalPackages: ["@prisma/client"],
  // Pin the project root (prevents Next from picking up stray lockfiles in parent folders)
  turbopack: { root: path.resolve(process.cwd()) },
};

export default nextConfig;
