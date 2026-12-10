/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["pg", "bcryptjs"],
  eslint: { ignoreDuringBuilds: true },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // Countries were removed (each country is one main chapter); keep old links working.
  async redirects() {
    return [
      { source: "/countries", destination: "/chapters", permanent: false },
      { source: "/countries/:path*", destination: "/chapters", permanent: false },
      // "Leadership" was renamed "Management" (labels only; database tables and /api/leadership are unchanged).
      { source: "/leadership", destination: "/management", permanent: false },
      { source: "/leadership/:path*", destination: "/management/:path*", permanent: false },
    ];
  },
};

export default nextConfig;
