import type { NextConfig } from 'next';

const supabase = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://localhost:54321');
const dev = process.env.NODE_ENV !== 'production';

// Next.js needs inline scripts here. For a stricter policy, move this to proxy.ts with a nonce per request.
const csp = (o: { script?: string; connect?: string } = {}) => [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${dev ? " 'unsafe-eval'" : ''}${o.script ?? ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabase.origin}`,
  `media-src 'self' blob: ${supabase.origin}`,
  "font-src 'self'",
  `connect-src 'self' ${supabase.origin} ${supabase.protocol === 'https:' ? 'wss' : 'ws'}://${supabase.host}${o.connect ?? ''}`,
  "worker-src 'self' blob:",
  'frame-src https://challenges.cloudflare.com',
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');
const daily = ' https://*.daily.co https://*.dailywebrtc.com https://*.dailywebrtc.net';

// a test address stays out of Google. Your real domain doesn't get this
const test = (process.env.NEXT_PUBLIC_SITE_URL ?? '').endsWith('.vercel.app');

const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['@tensorflow/tfjs', '@tensorflow/tfjs-backend-wasm', 'nsfwjs'],
  outputFileTracingIncludes: { '/api/**/*': ['./public/email/*.png'], '/api/photo': ['./node_modules/@tensorflow/tfjs-backend-wasm/dist/*.wasm'], '/api/cron': ['./node_modules/@tensorflow/tfjs-backend-wasm/dist/*.wasm'] }, // pictures inside emails, see lib/server.ts
  async headers() {
    return [
      // Next.js already keeps its own files for a year. These are ours: change the file name when the file changes
      { source: '/campus/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      // never saved anywhere: login, admin, anything about one person
      ...['/api/:path*', '/admin/:path*', '/call'].map((source) => ({ source, headers: [{ key: 'Cache-Control', value: 'private, no-store' }] })),
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: csp() },
          ...(test ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] : []),
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
        ],
      },
      { source: '/call', headers: [
        { key: 'Content-Security-Policy', value: csp({ script: ` 'wasm-unsafe-eval' blob:${daily}`, connect: `${daily} wss://*.daily.co wss://*.dailywebrtc.com wss://*.dailywebrtc.net https://prod-ks.pluot.blue` }) },
        { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()' },
      ] },
    ];
  },
};

export default config;
