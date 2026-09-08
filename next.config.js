/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Offline portfolio demo is a separate Next app; keep it out of production lint.
  eslint: {
    dirs: ['app', 'components', 'context', 'lib'],
  },
}

module.exports = nextConfig

