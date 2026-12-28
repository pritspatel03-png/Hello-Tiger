// Our own small picture model (NSFWJS), on our own server: no photo leaves it. It only looks for nudity.
// It can't tell whose face it is, how old someone is, or read words. Reports and the selfie check stay for that.
import { join } from 'node:path';
import { enableProdMode, ready, setBackend, tensor3d } from '@tensorflow/tfjs';
import { setWasmPaths } from '@tensorflow/tfjs-backend-wasm';
import { load, type NSFWJS } from 'nsfwjs/core';
import { MobileNetV2MidModel } from 'nsfwjs/models/mobilenet_v2_mid';
import sharp from 'sharp';

export type Verdict = { say: 'ok' | 'no' | 'unsure'; risk: number };
const CLEAN = 0.25, NUDE = 0.9; // photo_scores shows how often a person agrees. Move these, not the model
let model: Promise<NSFWJS> | undefined;
const brain = () => (model ??= (async () => { enableProdMode(); setWasmPaths(join(process.cwd(), 'node_modules/@tensorflow/tfjs-backend-wasm/dist/')); if (!(await setBackend('wasm'))) await setBackend('cpu'); // cpu is the same answer, ten times slower
  await ready(); return load('MobileNetV2Mid', { modelDefinitions: [MobileNetV2MidModel], type: 'graph' }); })().catch((e) => { model = undefined; throw e; }));

/** 0 is clean, 1 is nude. Half of "sexy" counts, so a beach photo goes to a person, never straight in the bin. */
export async function risk(file: Buffer) {
  const { data, info } = await sharp(file, { limitInputPixels: 20_000_000, failOn: 'error' }).rotate().flatten({ background: '#fff' }).toColourspace('srgb').resize(224, 224, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const m = await brain(), x = tensor3d(new Uint8Array(data), [info.height, info.width, info.channels as 3], 'int32');
  try {
    const p = Object.fromEntries((await m.classify(x)).map((c) => [c.className, c.probability])), nude = (p.Porn ?? 1) + (p.Hentai ?? 1);
    return { nude: Math.min(1, nude), risk: Math.min(1, nude + (p.Sexy ?? 1) / 2) };
  } finally { x.dispose(); }
}
/** Every copy a match could open is checked, or a changed app could send a clean big one and a nude small one. */
export async function judge(copies: Buffer[], blur: Buffer): Promise<Verdict> {
  const { width = 999, height = 999 } = await sharp(blur, { limitInputPixels: 1_000_000 }).metadata();
  const seen = []; for (const c of copies) seen.push(await risk(c));
  const worst = Math.max(...seen.map((s) => s.risk)), r = Math.round(worst * 1000) / 1000;
  if (!seen.length || !Number.isFinite(worst)) return { say: 'unsure', risk: 1 };
  if (seen.some((s) => s.nude >= NUDE)) return { say: 'no', risk: r };
  return { say: worst < CLEAN && width <= 40 && height <= 60 ? 'ok' : 'unsure', risk: r }; // a "blurry" copy with real detail in it is not blurry
}
