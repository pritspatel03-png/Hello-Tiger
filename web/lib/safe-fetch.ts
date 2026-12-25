import 'server-only';
import { lookup } from 'node:dns';
import { request } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';

// Fetches an address a student typed (a calendar link) without letting it reach our own network.
const blocked = new BlockList();
for (const [ip, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
  ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(ip, bits, 'ipv4');

// Only ordinary public IPv6 (2000::/3) is allowed, minus the ranges that wrap an IPv4 address
const publicV6 = new BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');
for (const [ip, bits] of [['2001::', 32], ['2001:db8::', 32], ['2002::', 16]] as const) blocked.addSubnet(ip, bits, 'ipv6');

export function isPublicAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return !blocked.check(ip, 'ipv4');
  if (kind === 6) return publicV6.check(ip, 'ipv6') && !blocked.check(ip, 'ipv6');
  return false;
}

// The check runs on the address the connection really uses, so a name can't change its mind in between
const safeLookup: LookupFunction = (host, options, done) => {
  lookup(host, { ...options, all: true }, (error, list) => {
    if (error) return done(error, '', 4);
    if (!list.length || !list.every((a) => isPublicAddress(a.address))) return done(new Error('That link is not allowed.'), '', 4);
    if (options.all) return (done as unknown as (e: null, l: typeof list) => void)(null, list);
    done(null, list[0].address, list[0].family);
  });
};

export function fetchCalendar(link: string, maxBytes = 1_000_000, ms = 5_000): Promise<string> {
  const url = new URL(link.trim().replace(/^webcal:/i, 'https:'));
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) throw new Error('Use a normal https link.');
  if (isIP(host)) throw new Error('That link is not allowed.');
  return new Promise((resolve, reject) => {
    const req = request(url, { lookup: safeLookup, signal: AbortSignal.timeout(ms), headers: { accept: 'text/calendar' } }, (res) => {
      // Redirects are refused, not followed
      if (res.statusCode !== 200) { res.destroy(); return reject(new Error('That calendar did not answer.')); }
      const parts: Buffer[] = []; let size = 0;
      res.on('data', (d: Buffer) => { size += d.length; if (size > maxBytes) { res.destroy(); reject(new Error('That calendar is too big.')); } else parts.push(d); });
      res.on('error', reject);
      res.on('end', () => {
        const text = Buffer.concat(parts).toString('utf8');
        if (text.trimStart().startsWith('BEGIN:VCALENDAR')) resolve(text); else reject(new Error('That is not a calendar link.'));
      });
    });
    req.on('error', reject);
    req.end();
  });
}
