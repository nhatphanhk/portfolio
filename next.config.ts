import type { NextConfig } from 'next';
import { ALLOWED_IFRAME_HOSTS } from './src/lib/blog-utils';

const nextConfig: NextConfig = {
  images: {
    // Uploads go to Vercel Blob in production (see src/app/api/upload/route.ts).
    // Any other remote host must render with `unoptimized` (see isVercelBlobUrl in src/lib/utils.ts).
    remotePatterns: [{ protocol: 'https', hostname: '**.public.blob.vercel-storage.com' }],
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'gsap', 'three'],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com" +
                (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''),
              ['frame-src', ...ALLOWED_IFRAME_HOSTS.map(host => 'https://' + host)].join(' '),
              "object-src 'none'",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com",
              "img-src 'self' data: blob: https:",
              "connect-src 'self' https:",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join('; '),
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/blogs',
        destination: '/blog',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
