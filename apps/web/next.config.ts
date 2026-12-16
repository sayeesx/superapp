import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@sutra/design-system', '@sutra/contracts'],
  images: { unoptimized: true },
};

export default nextConfig;
