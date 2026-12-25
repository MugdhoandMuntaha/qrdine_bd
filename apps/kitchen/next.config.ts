import type { NextConfig } from 'next';

const apiUrl = process.env.API_INTERNAL_URL || 'http://localhost:3000';

const allowedDevOrigins = [
  ...(process.env.DEV_LAN_IP ? [process.env.DEV_LAN_IP] : []),
  '*.trycloudflare.com',
  '*.lhr.life',
  '*.ngrok-free.app',
  '*.ngrok.io',
  '*.loca.lt',
  '*.local',
];

const nextConfig: NextConfig = {
  allowedDevOrigins,
  transpilePackages: ['@qrdine/ui'],
  images: { unoptimized: true },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${apiUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
