import type { NextConfig } from 'next';

const supabase = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://localhost:54321');
const dev = process.env.NODE_ENV !== 'production';

// Next.js needs inline scripts here. For a stricter policy, move this to proxy.ts with a nonce per request.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabase.origin}`, // add your GIF provider's exact image host
  `media-src 'self' blob: ${supabase.origin}`,
  "font-src 'self'",
  `connect-src 'self' ${supabase.origin} ${supabase.protocol === 'https:' ? 'wss' : 'ws'}://${supabase.host}`,
  'frame-src https://challenges.cloudflare.com https://open.spotify.com',
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const config: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      // Next.js already keeps its own files for a year. These are ours: change the file name when the picture changes
      { source: '/campus/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      // never saved anywhere: login, admin, anything about one person
      ...['/api/:path*', '/admin/:path*'].map((source) => ({ source, headers: [{ key: 'Cache-Control', value: 'private, no-store' }] })),
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()' },
        ],
      },
    ];
  },
};

export default config;
