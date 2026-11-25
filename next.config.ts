import type { NextConfig } from "next";

const SECURITY_HEADERS = [
  // BR 8.10. HSTS cuma berlaku lewat tunnel/domain HTTPS (adzan.zasaqu.uk) — tidak berdampak
  // ke akses http://localhost:3004 langsung di server ini.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // PRD mengizinkan kecuali /display "bila memang perlu disematkan" — tapi TV sekarang
  // memuat /display langsung di WebView (bukan lewat <iframe>), jadi DENY di semua halaman
  // tidak mengganggu itu. Kalau nanti memang perlu di-iframe-kan, longgarkan khusus /display.
  { key: "X-Frame-Options", value: "DENY" },
];

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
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
