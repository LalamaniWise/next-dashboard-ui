/** @type {import('next').NextConfig} */
const nextConfig = {
  // Ask NOVA takes a photo of a question (shrunk on the phone first)
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
  images: {
    remotePatterns: [{ hostname: "images.pexels.com" }],
  },
  // The test camera check's object detector runs only in the browser. Use the
  // library's browser build everywhere: its default build for the server is
  // the Node.js one, which needs native TensorFlow we don't install.
  turbopack: {
    resolveAlias: {
      "@vladmandic/human": "./node_modules/@vladmandic/human/dist/human.esm.js",
    },
  },
  // Read from disk when covers and PDFs are drawn. Listed so hosts that only
  // ship the files each route uses (like Vercel) include them.
  outputFileTracingIncludes: {
    "/**": ["./assets/fonts/*.otf", "./public/logo.png"],
  },
  // Basic hardening: no embedding in other sites' frames (clickjacking), no
  // content-type guessing, and no leaking full URLs to other sites
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      // The voice recorder needs the microphone (the later rule wins)
      {
        source: "/voice/:path*",
        headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" }],
      },
      // Tests use the front camera to check that no other phone is used
      {
        source: "/list/tests/:path*",
        headers: [{ key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" }],
      },
    ];
  },
};

export default nextConfig;
