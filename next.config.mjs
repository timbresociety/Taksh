/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  // Cloud Run runs the self-contained server in .next/standalone; Cloudflare Pages serves the static files.
  output: "standalone",
  // Prompts are read from disk at request time, so they must ship with the server bundle.
  outputFileTracingIncludes: { "/api/**": ["./prompts/**"] },
};

export default nextConfig;
