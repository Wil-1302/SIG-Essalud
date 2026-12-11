import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Las pruebas E2E compilan en otra carpeta (con variables de Supabase ficticias)
  // para no pisar la compilación normal.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
