import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@sutra/design-system', '@sutra/contracts'],
};

export default nextConfig;
