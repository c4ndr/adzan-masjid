import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  // pdfkit load file font standar bawaannya lewat require relatif ke lokasi paketnya sendiri
  // saat runtime — kalau di-bundle/inline oleh Turbopack, path itu rusak ("Cannot find module
  // ./standard-fonts/Helvetica.cjs"). Tandai external supaya tetap di-require apa adanya dari
  // node_modules, dan Next ikut menyalin foldernya ke build standalone.
  serverExternalPackages: ["pdfkit"],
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
