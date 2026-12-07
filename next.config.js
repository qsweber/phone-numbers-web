const { PHASE_DEVELOPMENT_SERVER } = require("next/constants");

module.exports = (phase) => {
  /** @type {import('next').NextConfig} */
  const nextConfig = {
    output: "export",
    trailingSlash: true,
    images: {
      unoptimized: true,
    },
    productionBrowserSourceMaps: true,
  };

  // In production, CloudFront proxies /api/* to the API. The dev server does the same against
  // the dev site, so the browser calls its own origin either way and the API needs no CORS.
  // Rewrites can't be combined with a static export, so the dev server skips the export, and it
  // skips the trailing-slash redirect, which would turn /api/v1/match into /api/v1/match/.
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    delete nextConfig.output;
    nextConfig.skipTrailingSlashRedirect = true;
    nextConfig.rewrites = async () => [
      {
        source: "/api/:path*",
        destination: "https://phonenumbers-dev.quinnweber.com/api/:path*",
      },
    ];
  }

  return nextConfig;
};
