import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The repo root holds another app's lockfile; keep Next tracing inside name-lab.
  outputFileTracingRoot: path.resolve(process.cwd()),
  outputFileTracingIncludes: { "/api/**/*": ["./prompts/**/*"] },
};

export default nextConfig;
