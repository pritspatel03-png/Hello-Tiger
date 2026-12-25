// Turns the kit's drawings and rope game into one file the app can load offline. Run after changing them: node scripts/art.mjs
import fs from 'node:fs';
const kit = new URL('../../kit/', import.meta.url), read = (p) => fs.readFileSync(new URL(p, kit), 'utf8');
const still = (svg) => svg.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/ (class|style)="[^"]*"/g, '');
const reactions = Object.fromEntries(fs.readdirSync(new URL('brand/gifs/', kit)).map((f) => [f.slice(4, -4), still(read('brand/gifs/' + f))]));
const half = read('screens/AppHalf.dc.html').match(/<svg[\s\S]*?<\/svg>/g).sort((a, b) => b.length - a.length)[0];
const rope = read('game/index.html').replace(/<link rel="stylesheet"[^>]*>/, '')
  .replace("'tiger.svg'", `'data:image/svg+xml,${encodeURIComponent(read('game/tiger.svg')).replace(/'/g, '%27')}'`).replace(/<script src="([^"]+)"><\/script>/g, (_, f) => `<script>${read('game/' + f)}</script>`);
if (/<script src|https?:\/\/(?!www\.w3\.org)|'tiger\.svg'/.test(rope)) throw new Error('the game must not load anything from the internet');
fs.writeFileSync(new URL('../src/lib/art.ts', import.meta.url), `// Made by scripts/art.mjs. Do not edit.\nexport const REACTIONS: Record<string, string> = ${JSON.stringify(reactions)};\nexport const HALF = ${JSON.stringify(still(half))};\nexport const ROPE = ${JSON.stringify(rope)};\n`);
