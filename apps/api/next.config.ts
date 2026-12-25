import type { NextConfig } from 'next';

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
  serverExternalPackages: ['@electric-sql/pglite', 'pg', 'bcryptjs', 'qrcode', 'nodemailer'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
