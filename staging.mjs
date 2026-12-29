// Staging: the whole app on this computer with made-up people. Never touches the live database, never sends an email.
//   node staging.mjs            then open http://localhost:3100 (app) and http://localhost:3100/admin
//   node staging.mjs --quick    without rebuilding the app, when only web/ or the database changed
// Needs Docker. Login codes show here in the terminal. Ctrl+C stops it; `npx supabase stop` also stops the database and keeps its data.
import { execSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url)), DIST = join(ROOT, 'app', 'dist'), SITE = 'http://localhost:3100';
for (const f of ['web/.env.local', 'app/.env']) {
  const url = /^(?:NEXT|EXPO)_PUBLIC_SUPABASE_URL="?([^"\r\n]*)/m.exec(existsSync(join(ROOT, f)) ? readFileSync(join(ROOT, f), 'utf8') : '')?.[1];
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url ?? '')) { console.error(`STOPPED: ${f} doesn't point at this computer's database. Staging must never use the live one.`); process.exit(1); }
}
const env = { ...process.env, NODE_OPTIONS: process.env.NODE_OPTIONS || '--use-system-ca --no-deprecation' }, run = (cmd, cwd = ROOT) => execSync(cmd, { cwd, env, stdio: 'inherit' });
run('npx supabase start -x studio,logflare,vector,postgres-meta,edge-runtime,imgproxy');
run('npx supabase migration up --local --include-all');
if (!process.argv.includes('--quick') || !existsSync(join(DIST, 'index.html'))) run('npx expo export -p web', join(ROOT, 'app'));

// no mail login and no robot check: codes are printed instead of sent
const next = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-p', '3101', '-H', 'localhost'], { cwd: join(ROOT, 'web'), stdio: 'inherit', env: { ...env, TURNSTILE_SECRET_KEY: '', NEXT_PUBLIC_TURNSTILE_SITE_KEY: '', SMTP_USER: '', SMTP_PASS: '', NEXT_PUBLIC_SITE_URL: SITE } });
process.on('exit', () => next.kill());
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit());

// one address for both, as the login only accepts its own site
const TYPE = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.svg': 'image/svg+xml' };
http.createServer((q, r) => {
  if (/^\/(api|gif|_next|admin|scenes|brand|campus)\b/.test(q.url)) {
    const x = http.request({ host: 'localhost', port: 3101, path: q.url, method: q.method, headers: { ...q.headers, host: 'localhost:3100' } }, (y) => { r.writeHead(y.statusCode, y.headers); y.pipe(r); });
    x.on('error', () => { r.writeHead(502); r.end('Still starting. Try again in a few seconds.'); });
    return void q.pipe(x);
  }
  let f = join(DIST, 'index.html');
  try { const g = join(DIST, decodeURIComponent(q.url.split('?')[0])); if (g.startsWith(DIST + sep) && statSync(g).isFile()) f = g; } catch { /* a page, not a file */ }
  r.writeHead(200, { 'Content-Type': TYPE[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f));
}).on('upgrade', (q, sock, head) => { // the admin's live reload
  const x = net.connect(3101, 'localhost', () => { x.write(`${q.method} ${q.url} HTTP/1.1\r\n${q.rawHeaders.map((v, i) => v + (i % 2 ? '\r\n' : ': ')).join('')}\r\n`); x.write(head); sock.pipe(x).pipe(sock); });
  x.on('error', () => sock.destroy()); sock.on('error', () => x.destroy());
}).listen(3100, 'localhost', () => console.log(`\nStaging is on: ${SITE}  and  ${SITE}/admin\n`));
