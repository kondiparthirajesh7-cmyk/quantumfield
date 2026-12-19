// FastAPI backend (quantumshield.api.app:app).
// - Local dev: proxied to uvicorn so the browser talks to one origin and the API needs no CORS.
// - Hosted on Vercel (InsForge deployments): the same FastAPI app runs as a Python serverless
//   function at api/index.py, routed by vercel.json, so no proxy is needed.
const API_URL = process.env.QS_API_URL ?? "http://127.0.0.1:8000";
const ON_VERCEL = Boolean(process.env.VERCEL);

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Separate output folders let a second dev server or a verification build run
  // without overwriting the chunks of a dev server that is already running.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    // The sample CSV is read from disk at request time; make sure it ships with the route.
    outputFileTracingIncludes: { "/sample-cbom": ["./samples/**", "../samples/**"] },
  },
  async rewrites() {
    return ON_VERCEL ? [] : [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
