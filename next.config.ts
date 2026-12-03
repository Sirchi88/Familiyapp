import type { NextConfig } from "next";

// Architekturentscheidung (siehe docs/ARCHITEKTUR.md):
// Family Hub ist eine vollständig authentifizierte, personalisierte Anwendung.
// Wir nutzen daher das klassische dynamische Rendering pro Request statt
// Cache Components. Supabase-RLS ist die maßgebliche Sicherheitsgrenze.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self)" },
        ],
      },
    ];
  },
};

export default nextConfig;
