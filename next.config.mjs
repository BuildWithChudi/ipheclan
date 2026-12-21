/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  { key: "X-DNS-Prefetch-Control", value: "on" },
];

// The camera is blocked everywhere except /admin, where the door scanner
// needs it. The header is fixed when a document loads, so it covers all of
// /admin rather than just /admin/door (the admin navigates between its pages
// without reloading).
const permissions = (camera) => ({
  key: "Permissions-Policy",
  value: `camera=${camera}, microphone=(), geolocation=(), interest-cohort=()`,
});

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    // Product photos are resized in the browser before upload, but leave room.
    serverActions: { bodySizeLimit: "5mb" },
    // The share card reads its font from disk at request time.
    outputFileTracingIncludes: {
      "/t/[code]/card": ["./src/assets/fonts/**"],
      "/t/[code]/wallpaper": ["./src/assets/fonts/**"],
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "ik.imagekit.io",
        pathname: "/chewdee/**",
      },
    ],
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/((?!admin).*)",
        headers: [permissions("()")],
      },
      {
        source: "/admin/:path*",
        headers: [permissions("(self)")],
      },
      {
        // The ticket email loads the display font from here. Mail apps fetch
        // it from another origin, so it has to be allowed for everyone.
        source: "/fonts/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        // Tickets, orders and admin pages are personal. Keep them out of
        // shared caches and search results.
        source: "/:area(admin|t|o|checkout|mock-pay)/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
    ];
  },
};

export default nextConfig;
