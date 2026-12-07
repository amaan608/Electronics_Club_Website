import path from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  // Self-contained server for the Docker image (ignored by Vercel).
  output: "standalone",
  outputFileTracingRoot: path.join(__dirname),
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ["mongoose", "mongodb", "nodemailer"],
  // Stops other sites from framing pages (clickjacking) and tightens browser defaults.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          // Browsers ignore this header on plain-HTTP responses, so local development is unaffected.
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
};
export default config;
