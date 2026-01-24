import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable static export for Tauri
  output: "export",

  // Disable image optimization for static export
  images: {
    unoptimized: true,
  },

  // Ensure trailing slashes for proper file:// protocol handling
  trailingSlash: true,
};

export default nextConfig;
