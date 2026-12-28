// The photo check on a small drawing. No nude pictures are kept here, so "nude is refused" is not tested.
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { judge } from './photo.ts';
const face = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500" width="1000" height="1250"><rect width="400" height="500" fill="#8fc3e0"/><rect y="330" width="400" height="170" fill="#f4f8fb"/><path d="M60 500C70 390 330 390 340 500z" fill="#38567d"/><rect x="170" y="300" width="60" height="100" fill="#d9a279"/><circle cx="200" cy="220" r="95" fill="#e8b48c"/><path d="M100 215C95 90 305 90 300 215C260 150 140 150 100 215z" fill="#5a3220"/><circle cx="165" cy="220" r="9"/><circle cx="235" cy="220" r="9"/><path d="M165 265Q200 295 235 265" stroke="#7a2b22" stroke-width="7" fill="none"/></svg>';
const jpg = (w: number) => sharp(Buffer.from(face)).resize(w).jpeg().toBuffer();
const big = await jpg(1000), small = await jpg(400), blur = await jpg(20);
assert.equal((await judge([big, small], blur)).say, 'ok', 'a clean photo passes by itself');
assert.equal((await judge([big, small], small)).say, 'unsure', 'a blurry copy that is not blurry goes to a person');
assert.equal((await judge([], blur)).say, 'unsure', 'nothing to look at is never okay');
await assert.rejects(judge([Buffer.from('not a picture')], blur), 'a file that is no picture never passes');
console.log('photo check ok');
