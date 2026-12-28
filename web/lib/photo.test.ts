// The photo check on drawings from the repository. No nude pictures are kept here, so "nude is refused" is not tested.
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { judge } from './photo.ts';
import { portrait } from '../../supabase/tests/seed/art.mjs';
const who = { style: 'long', hair: '#5a3220', skin: '#e8b48c', top: '#e4572e' }, jpg = (w: number) => sharp(Buffer.from(portrait(who, 'campus', 1))).resize(w).jpeg().toBuffer();
const big = await jpg(1000), small = await jpg(400), blur = await jpg(20);
assert.equal((await judge([big, small], blur)).say, 'ok', 'a clean photo passes by itself');
assert.equal((await judge([big, small], small)).say, 'unsure', 'a blurry copy that is not blurry goes to a person');
assert.equal((await judge([], blur)).say, 'unsure', 'nothing to look at is never okay');
await assert.rejects(judge([Buffer.from('not a picture')], blur), 'a file that is no picture never passes');
console.log('photo check ok');
