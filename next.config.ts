import path from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  // Self-contained server for the Docker image (ignored by Vercel).
  output: "standalone",
  outputFileTracingRoot: path.join(__dirname),
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ["mongoose", "mongodb", "nodemailer"],
};
export default config;
