import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@sgu-homework/shared'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
