// Hello Tiger campus: Henry Hicks, the Killam and the SUB, modelled from photos,
// with the quad, the turf field and the Northwest Arm behind. A bright winter day after snow, with more coming down,
// facing west down University Avenue.
// Units are metres. +z faces the viewer, Henry Hicks sits at z = 0.
import * as THREE from 'three';
import { EffectComposer } from './three-addons-0.180.0/postprocessing/EffectComposer.js';
import { RenderPass } from './three-addons-0.180.0/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './three-addons-0.180.0/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './three-addons-0.180.0/postprocessing/OutputPass.js';

const PI = Math.PI;
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const R = (a, b) => a + (b - a) * rnd();

// ---------- textures drawn in code, so nothing is copied from a photo ----------
function tex(w, h, draw, rep = 1, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function stones(colours, mortar, rowMin, rowMax, wMin, wMax) {
  const S = 1024, list = [];
  let y = 0;
  while (y < S) {
    const h = Math.min(R(rowMin, rowMax), S - y);
    let x = 0;
    while (x < S) { const w = Math.min(R(wMin, wMax), S - x); list.push([x, y, w, h, colours[(rnd() * colours.length) | 0], rnd()]); x += w; }
    y += h;
  }
  const paint = (bump) => (g) => {
    g.fillStyle = bump ? '#333' : mortar; g.fillRect(0, 0, S, S);
    for (const [x, y, w, h, col, v] of list) {
      const l = (130 + v * 110) | 0;
      g.fillStyle = bump ? `rgb(${l},${l},${l})` : col;
      g.beginPath(); g.roundRect(x + 2.5, y + 2.5, Math.max(1, w - 5), Math.max(1, h - 5), 6); g.fill();
      for (let k = 0; k < 7; k++) {
        g.fillStyle = v < 0.5 ? 'rgba(255,240,210,.07)' : 'rgba(0,0,0,.12)';
        g.fillRect(x + 4 + rnd() * Math.max(1, w - 18), y + 4 + rnd() * Math.max(1, h - 12), R(4, 16), R(2, 7));
      }
    }
  };
  return { map: tex(S, S, paint(false), 1 / 7), bumpMap: tex(S, S, paint(true), 1 / 7, false) };
}
const concrete = (base, dark, streaks, dots) => tex(512, 512, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < dots; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.13)' : 'rgba(0,0,0,.16)'; g.fillRect(rnd() * w, rnd() * h, R(1, 3), R(1, 3)); }
  for (let i = 0; i < streaks; i++) {
    const x = rnd() * w, gr = g.createLinearGradient(0, 0, 0, h * R(0.4, 1));
    gr.addColorStop(0, dark); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x, 0, R(3, 22), h);
  }
}, 1);

// ---------- snow ----------
// one repeating noise picture for everything: slope in red and green, height in blue, white noise in alpha
const NS = 256, bumps = new Float32Array(NS * NS);
let noiseMap;
function noise() {
  for (let o = 0, p = 4, a = 1; o < 6; o++, p *= 2, a *= 0.55) {
    const g = Float32Array.from({ length: p * p }, rnd), s = NS / p;
    for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++) {
      const i = (x / s) | 0, j = (y / s) | 0, u = x / s - i, v = y / s - j, e = u * u * (3 - 2 * u), f = v * v * (3 - 2 * v), i1 = (i + 1) % p, j1 = (j + 1) % p;
      bumps[y * NS + x] += a * ((g[j * p + i] * (1 - e) + g[j * p + i1] * e) * (1 - f) + (g[j1 * p + i] * (1 - e) + g[j1 * p + i1] * e) * f);
    }
  }
  let lo = 9, hi = 0; for (const v of bumps) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let i = 0; i < bumps.length; i++) bumps[i] = (bumps[i] - lo) / (hi - lo);
  const d = new Uint8Array(NS * NS * 4), H = (x, y) => bumps[((y + NS) % NS) * NS + ((x + NS) % NS)];
  for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++) { const i = (y * NS + x) * 4; d[i] = 127.5 + (H(x - 1, y) - H(x + 1, y)) * 900; d[i + 1] = 127.5 + (H(x, y - 1) - H(x, y + 1)) * 900; d[i + 2] = H(x, y) * 255; d[i + 3] = rnd() * 255; }
  noiseMap = new THREE.DataTexture(new Uint8ClampedArray(d), NS, NS); noiseMap.wrapS = noiseMap.wrapT = THREE.RepeatWrapping; noiseMap.magFilter = THREE.LinearFilter; noiseMap.minFilter = THREE.LinearMipmapLinearFilter; noiseMap.generateMipmaps = true; noiseMap.anisotropy = 4; noiseMap.needsUpdate = true;
}
// the same noise for building the ground, 0 to 1
function bump(x, z) { const f = (v) => { v *= NS; const i = Math.floor(v); return [((i % NS) + NS) % NS, v - i]; }, [i, u] = f(x), [j, v] = f(z), i1 = (i + 1) % NS, j1 = (j + 1) % NS; return (bumps[j * NS + i] * (1 - u) + bumps[j * NS + i1] * u) * (1 - v) + (bumps[j1 * NS + i] * (1 - u) + bumps[j1 * NS + i1] * u) * v; }

const SNOW = { uNoise: { value: null }, uMirror: { value: null }, uMirrorAt: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 } };
// COVER lies on whatever faces the sky. WALK is trodden snow, slush, wet stone and ice. WATER is the Arm. GROUND is all snow.
function snowy(mat) {
  const kind = mat.userData.kind ?? 'COVER', amount = { value: mat.userData.snow ?? 1 }, before = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => kind + before.toString().length;
  mat.onBeforeCompile = (h, r) => {
    before.call(mat, h, r); Object.assign(h.uniforms, SNOW, { uSnow: amount });
    h.fragmentShader = h.fragmentShader.replace('#include <common>', `#include <common>
      #define ${kind}
      uniform sampler2D uNoise, uMirror; uniform mat4 uMirrorAt; uniform float uMirrorOn, uSnow;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 sP = (vec4(-vViewPosition, 0.) * viewMatrix).xyz + cameraPosition, sG = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
      float sD = length(vViewPosition), sIce = 0., sK = 1.;
      vec4 s1 = texture2D(uNoise, sP.xz * .021), s2 = texture2D(uNoise, sP.xz * .13 + s1.xy * .4), s3 = texture2D(uNoise, sP.xz * .9 + sP.y * .31);
      vec3 sC = vec3(.88, .91, .95) * (.93 + .12 * s2.b);
      #if defined(COVER)
        float sH = s1.b * .3 + s2.b * .4 + s3.b * .3;
        sK = smoothstep(.36, .60, sG.y + (sH - .5) * .75) * min(1., uSnow * 1.3);
        sK = max(sK, smoothstep(.66, .92, s2.b * .5 + .62 - sP.y * .95) * uSnow * .8 * step(-.3, sG.y));   // blown against the foot of walls
        if (uSnow < .9) sK *= smoothstep(1. - uSnow, 1.25 - uSnow, sH);
      #elif defined(WALK)
        float sH = s2.b * .55 + s1.b * .3 + s3.b * .15;
        sK = smoothstep(.36, .50, sH); sIce = smoothstep(.40, .34, sH);
        sC = mix(vec3(.60, .63, .675), sC * .95, smoothstep(.42, .62, sH + (s3.b - .5) * .35));   // slush, then trodden snow
        diffuseColor.rgb = mix(diffuseColor.rgb * .5, vec3(.24, .32, .39), sIce * .8);          // wet stone, then ice
        roughnessFactor = mix(.34, .05, sIce);
      #elif defined(WATER)
        sK = smoothstep(.60, .64, s1.b * .7 + texture2D(uNoise, sP.xz * .006).b * .45);
        sIce = 1. - sK; normal = normalize(normal + (viewMatrix * vec4((s2.x - .5) * .05, 0., (s2.y - .5) * .05, 0.)).xyz);
      #endif
      diffuseColor.rgb = mix(diffuseColor.rgb, sC, sK); roughnessFactor = mix(roughnessFactor, .88, sK); metalnessFactor *= 1. - sK;
      vec2 sR = ((s2.xy - .5) * .8 + (s3.xy - .5) * .75 * smoothstep(60., 8., sD));
      normal = normalize(mix(normal, (viewMatrix * vec4(normalize(sG + vec3(sR.x, 0., sR.y)), 0.)).xyz, sK * step(.05, sG.y)));
      totalEmissiveRadiance *= 1. - sK;`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      #if defined(USE_ENVMAP) && defined(RE_IndirectDiffuse)
        iblIrradiance = vec3(0.);   // the sky picture is only for reflections: the hemisphere light already does the rest
      #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0 && !defined(COVER)
      { // glints: tiny mirrors, only where the sun reaches
        vec2 c = floor(sP.xz * exp2(floor(log2(620. / max(sD, 2.)))));
        vec3 q = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * 43758.5453);
        vec3 hv = inverseTransformDirection(normalize(directionalLights[0].direction + normalize(vViewPosition)), viewMatrix);
        float g = pow(max(0., dot(normalize(vec3(q.x - .5, .42, q.y - .5)), hv)), 700.) * step(.55, q.z);
        reflectedLight.directSpecular += g * sK * step(.4, sG.y) * smoothstep(.12, .3, reflectedLight.directDiffuse.r) * vec3(5., 4.8, 4.4);
      }
      #endif`)
      .replace('#include <opaque_fragment>', `
      #if defined(WALK) || defined(WATER)
      if (uMirrorOn > 0. && sIce * (1. - sK) > .01) {
        vec4 m = uMirrorAt * vec4(sP.x + (s2.x - .5) * .25, sP.y, sP.z + (s2.y - .5) * .25, 1.);
        float fr = .05 + .95 * pow(1. - max(0., dot(normal, normalize(vViewPosition))), 4.);
        outgoingLight += (texture2DProj(uMirror, m).rgb * min(1., fr * 1.6) - totalSpecular) * sIce * (1. - sK) * uMirrorOn;
      }
      #endif
      #include <opaque_fragment>`);
  };
}

const M = {};
function materials() {
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
  M.iron = std({ ...stones(['#5c5a57', '#6d675d', '#4b4a4b', '#7a6f60', '#66594b', '#54524e', '#81796b'], '#a59a84', 28, 58, 34, 120), bumpScale: 3 });
  M.ashlar = std({ ...stones(['#6c716c', '#7b7f78', '#5f6562', '#868779', '#70746e'], '#b5b3a6', 34, 80, 60, 170), bumpScale: 2.4 });
  M.sand = std({ map: concrete('#c9ad7c', 'rgba(90,64,30,.16)', 18, 5000) });
  M.sandDark = std({ map: M.sand.map, color: '#c9b592' });
  M.panel = std({ map: concrete('#a9a8a6', 'rgba(50,50,52,.13)', 20, 22000), roughness: 1 });
  M.crown = std({ map: concrete('#b9ab98', 'rgba(70,56,40,.22)', 22, 3500) });
  M.weather = std({ map: concrete('#8b857c', 'rgba(25,23,22,.42)', 60, 4000) });
  M.fin = std({ color: '#cfc8bb' });
  M.white = std({ color: '#f1ead9', roughness: 0.5 });
  M.red = std({ color: '#8f2323', roughness: 0.45 });
  M.black = std({ color: '#141518', roughness: 0.4 });
  M.metal = std({ color: '#b9bec2', roughness: 0.35, metalness: 0.5 });
  M.lead = std({ color: '#5d443b', roughness: 0.55, metalness: 0.25 });
  M.verdigris = std({ color: '#6fa394', roughness: 0.5, metalness: 0.4 });
  M.gold = std({ color: '#ffb80f', roughness: 0.32, metalness: 0.08, emissive: '#ffae00', emissiveIntensity: 0.22 }); M.gold.userData.snow = 0.55;
  M.snow = std({ color: '#e4eaf2', roughness: 0.9 });   // flat roofs and the tops of ledges
  M.slate = std({ map: tex(256, 256, (g, w, h) => { g.fillStyle = '#5f7783'; g.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { g.fillStyle = ['#567080', '#68808a', '#5b7a7c', '#6d8690'][i % 4]; g.fillRect(i * 16, 0, 15, h); g.fillStyle = 'rgba(20,34,42,.55)'; g.fillRect(i * 16 + 14, 0, 2, h); } for (let i = 0; i < 260; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(160,200,190,.12)' : 'rgba(20,30,40,.14)'; g.fillRect(rnd() * w, rnd() * h, 3, R(8, 40)); } }), roughness: 0.6, side: THREE.DoubleSide });
  M.grey = std({ color: '#8b9296', roughness: 0.8, side: THREE.DoubleSide });
  M.brick = std({ map: concrete('#9a5a44', 'rgba(60,24,14,.2)', 20, 9000) });
  M.pale = std({ color: '#e4e3de' }); M.asphalt = std({ map: concrete('#6c6d70', 'rgba(20,20,24,.14)', 14, 16000), roughness: 1 });
  M.wood = std({ color: '#a9713f', roughness: 0.7 }); M.hedge = std({ color: '#3f4f35', roughness: 1 });
  M.dirt = std({ color: '#a08d68', roughness: 1 }); M.net = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.32, wireframe: true });
  M.blue = std({ color: '#1f6fd0', roughness: 0.4 }); M.yellow = std({ color: '#ffd23c', roughness: 0.45 }); M.ball = std({ color: '#7a3d1c', roughness: 0.6 });
  for (const m of [M.asphalt]) m.userData.kind = 'WALK';
  M.path = std({ map: tex(512, 512, (g, w, h) => { g.fillStyle = '#cfc4b2'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.2)' : 'rgba(80,60,40,.16)'; g.fillRect(rnd() * w, rnd() * h, R(1, 4), R(1, 4)); } g.fillStyle = 'rgba(70,56,40,.4)'; g.fillRect(0, 0, w, 5); g.fillRect(0, h / 2, w, 5); for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(90,70,45,.1)'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, R(10, 60), R(6, 30), rnd() * 3, 0, 7); g.fill(); } }), roughness: 1 });
  M.path.userData.kind = 'WALK'; M.bark = std({ color: '#43372e' });
  M.pine = std({ color: '#2b4a35', side: THREE.DoubleSide });
  M.lamp = new THREE.MeshStandardMaterial({ color: '#fbf6e8', emissive: '#ffd58a', emissiveIntensity: 1.7 });
  // what you see through a lit window: ceiling lights, a soft wall, dark shapes low down
  const rooms = tex(128, 128, (g, w) => { const b = g.createLinearGradient(0, 0, 0, w); b.addColorStop(0, '#fff'); b.addColorStop(0.45, '#c9b9a0'); b.addColorStop(1, '#6a5238'); g.fillStyle = b; g.fillRect(0, 0, w, w); g.fillStyle = 'rgba(40,26,14,.5)'; for (const [x, y, a, h] of [[6, 84, 30, 44], [44, 98, 34, 30], [88, 74, 22, 54]]) g.fillRect(x, y, a, h); g.fillStyle = '#fff'; g.fillRect(14, 12, 40, 5); g.fillRect(74, 12, 40, 5); });
  const lit = (c, i) => new THREE.MeshStandardMaterial({ color: '#4a4238', emissive: c, emissiveIntensity: i, emissiveMap: rooms, roughness: 0.12 });
  M.lit = lit('#ffa648', 1.05); M.lit2 = lit('#ffc27a', 1.45);
  M.dark = std({ color: '#33424f', roughness: 0.12, metalness: 0.45 });
  M.glass = new THREE.MeshStandardMaterial({ color: '#1d3038', emissive: '#e2a04a', emissiveIntensity: 0.1, roughness: 0.08, metalness: 0.5 });
  M.room = [0.5, 0.34, 0.2].map((e) => new THREE.MeshStandardMaterial({ color: '#4a5358', emissive: '#f0a040', emissiveIntensity: e * 1.5, roughness: 0.1, metalness: 0.3 }));
  M.floor = std({ color: '#3a2a1c' });
  M.teal = new THREE.MeshStandardMaterial({ color: '#8fc4b4', emissive: '#5fa38f', emissiveIntensity: 0.32, roughness: 0.2 });
  for (const c of ['#d8372f', '#2458b5', '#1f8a4c', '#6b3fa0', '#f2a007']) (M.chairs ||= []).push(std({ color: c, roughness: 0.55 }));
}

// ---------- every box with the same material becomes one draw call ----------
const bag = new Map(), unit = new THREE.BoxGeometry(1, 1, 1);
function box(mat, P, x, y, z, w, h, d, rz = 0, ry = 0, rx = 0) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(w, h, d));
  if (P) m.premultiply(P);
  if (!bag.has(mat)) bag.set(mat, []);
  bag.get(mat).push(m);
}
const bag2 = new Map();
function put(geo, mat, m, colour) { let e = bag2.get(geo); if (!e) bag2.set(geo, (e = new Map())); if (!e.has(mat)) e.set(mat, []); e.get(mat).push([m, colour]); }
const V3 = THREE.Vector3, mat4 = (x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(sx, sy, sz));
const G = {};
function shapes() { G.cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 14); G.ball = new THREE.IcosahedronGeometry(1, 2); G.blob = new THREE.IcosahedronGeometry(1, 1); G.wheel = new THREE.TorusGeometry(0.33, 0.035, 6, 20); G.card = new THREE.PlaneGeometry(1, 1); G.twig = new THREE.CylinderGeometry(0.34, 0.5, 1, 4, 1, true); G.berry = new THREE.IcosahedronGeometry(1, 0);
  // a pillow of snow, one unit wide, that sits on benches, cars and walls
  G.cap = new THREE.PlaneGeometry(1, 1, 8, 8); G.cap.rotateX(-PI / 2); const cp = G.cap.attributes.position;
  for (let i = 0; i < cp.count; i++) { const a = Math.sin(cp.getX(i) * PI), b = Math.sin(cp.getZ(i) * PI); cp.setXYZ(i, a / 2, Math.sqrt(Math.max(0, (1 - a ** 4) * (1 - b ** 4))), b / 2); } G.cap.computeVertexNormals();
  // far trees: a pointed evergreen and a round bare crown, light enough to draw thousands
  const cones = []; for (let i = 0; i < 3; i++) for (let k = 0; k < 7; k++) { const a = k / 7 * PI * 2 + i, b = a + PI * 2 / 7, q = 0.62 - i * 0.17, y = -0.75 + i * 0.6; cones.push(Math.cos(b) * q, y, Math.sin(b) * q, Math.cos(a) * q, y, Math.sin(a) * q, 0, y + 0.95, 0); }
  G.spruce = new THREE.BufferGeometry(); G.spruce.setAttribute('position', new THREE.Float32BufferAttribute(cones, 3)); G.spruce.setAttribute('uv', new THREE.Float32BufferAttribute(cones.flatMap((_, i) => (i % 3 ? [] : [cones[i] + 0.5, cones[i + 1]])), 2)); G.spruce.computeVertexNormals();
  G.crown = new THREE.BufferGeometry(); G.crown.setAttribute('position', new THREE.Float32BufferAttribute([0, 1].flatMap((k) => [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].flatMap(([a, y]) => (k ? [0, y, a] : [a, y, 0]))), 3)); G.crown.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1].flatMap(() => [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), 2)); G.crown.setAttribute('normal', new THREE.Float32BufferAttribute(Array(12).fill([0, 0.8, 0.6]).flat(), 3));
  const b = [], n = []; for (let i = 0; i < 6; i++) { const a = i * 1.05, r = 0.05 + 0.05 * (i % 3), x = Math.cos(a) * r, z = Math.sin(a) * r, lx = Math.cos(a) * 0.09, lz = Math.sin(a) * 0.09, w = 0.018; b.push(x - w * Math.sin(a), 0, z + w * Math.cos(a), x + w * Math.sin(a), 0, z - w * Math.cos(a), x + lx, 0.16 + 0.09 * ((i * 7) % 5) / 5, z + lz); for (let k = 0; k < 3; k++) n.push(0, 1, 0); }
  G.tuft = new THREE.BufferGeometry(); G.tuft.setAttribute('position', new THREE.Float32BufferAttribute(b, 3)); G.tuft.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); }
function flush(scene) {
  for (const [geo, mats] of bag2) for (const [mat, list] of mats) {
    const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([m, c], i) => { im.setMatrixAt(i, m); if (list[0][1]) im.setColorAt(i, c); });
    im.castShadow = !mat.userData.flat; im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
  }
  bag2.clear();
  for (const [mat, list] of bag) {
    const im = new THREE.InstancedMesh(unit, mat, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
  }
  bag.clear();
}
function add(scene, geo, mat, P) {
  const m = new THREE.Mesh(geo, mat); if (P) m.applyMatrix4(P);
  m.castShadow = m.receiveShadow = true; scene.add(m); return m;
}
const cap = (P, x, y, z, w, h, d, rz = 0, ry = 0, rx = 0) => put(G.cap, M.snow, mat4(x, y, z, w, h, d, rx, ry, rz).premultiply(P ?? new THREE.Matrix4()));
const at = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
// a solid block whose texture is measured in metres
function block(scene, mat, P, x, y, z, w, h, d, div = 1) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, uv.getX(i) * dims[f][0] / div, uv.getY(i) * dims[f][1] / div);
  g.translate(x, y, z); return add(scene, g, mat, P);
}
let wn = 0;
// white sash window, sitting almost flush with the wall like the real ones
function sash(P, x, y, w, h, cols = 4, rows = 4, on) {
  wn++; const lit = on ?? (wn * 7919) % 10 < 4;
  box(lit ? (wn % 3 ? M.lit : M.lit2) : M.dark, P, x, y + h / 2, 0.04, w, h, 0.06);
  for (const s of [-1, 1]) box(M.white, P, x + s * w / 2, y + h / 2, 0.1, 0.17, h + 0.17, 0.16);
  box(M.white, P, x, y, 0.12, w + 0.3, 0.17, 0.24); box(M.white, P, x, y + h, 0.1, w + 0.17, 0.17, 0.16);
  box(M.white, P, x, y + h / 2, 0.1, w, 0.1, 0.1);
  for (let i = 1; i < cols; i++) box(M.white, P, x - w / 2 + w * i / cols, y + h / 2, 0.08, 0.05, h, 0.05);
  for (let i = 1; i < rows; i++) if (i * 2 !== rows) box(M.white, P, x, y + h * i / rows, 0.08, w, 0.05, 0.05);
}

// a pitched roof. The ridge runs along the longer side
function hip(scene, mat, P, x0, x1, z0, z1, y, h, gable = 0) {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, longX = w > d, q = gable ? 0 : Math.min(w, d) / 2;
  const a = longX ? [x0 + q, y + h, cz] : [cx, y + h, z0 + q], b = longX ? [x1 - q, y + h, cz] : [cx, y + h, z1 - q], A = [x0, y, z1], B = [x1, y, z1], C = [x1, y, z0], D = [x0, y, z0];
  const quad = longX ? [[A, B, b, a], [C, D, a, b], [B, C, b], [D, A, a]] : [[B, C, a, b], [D, A, b, a], [A, B, b], [C, D, a]], pos = [], uv = [];
  for (const f of quad) { const u = new V3(...f[1]).sub(new V3(...f[0])).normalize(), t = (p) => { const v = new V3(...p).sub(new V3(...f[0])), k = v.dot(u); return [k / 7, Math.sqrt(Math.max(0, v.lengthSq() - k * k)) / 7]; }; for (const i of f.length > 3 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) { pos.push(...f[i]); uv.push(...t(f[i])); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  if (mat !== M.snow) hip(scene, M.snow, P, x0 + 0.45, x1 - 0.45, z0 + 0.45, z1 - 0.45, y + 0.38, h, gable);   // stops short of the eaves
  return add(scene, g, mat, P);
}
// ---------- Henry Hicks Building ----------
function hicks(scene) {
  const TOP = 12.9;
  // one stretch of wall: tall ground floor, second floor, heavy cornice, low attic floor
  const wing = (P, x0, x1, xs, depth) => {
    const w = x1 - x0, c = (x0 + x1) / 2;
    block(scene, M.iron, P, c, TOP / 2, -depth / 2, w, TOP, depth);
    box(M.sandDark, P, c, 0.45, 0.1, w, 0.9, 0.3);
    box(M.sand, P, c, 4.75, 0.06, w, 0.42, 0.24);
    box(M.sand, P, c, 8.75, 0.12, w, 0.55, 0.4); box(M.sand, P, c, 9.15, 0.3, w, 0.26, 0.8); box(M.snow, P, c, 9.37, 0.27, w, 0.18, 0.66);
    box(M.sand, P, c, TOP + 0.1, 0.1, w, 0.34, 0.5); box(M.sandDark, P, c, TOP + 0.36, 0.16, w, 0.2, 0.7); box(M.snow, P, c, TOP + 0.55, -depth / 2, w, 0.24, depth);
    xs.forEach((x) => { sash(P, x, 1.45, 1.55, 2.75); sash(P, x, 5.45, 1.55, 2.5); sash(P, x, 10.0, 1.6, 1.9, 4, 4); });
  };
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? [9.2, 25] : [-25, -9.2];
    wing(at(0, 0, 0), a, b, [11.4, 14.9, 18.4, 21.9].map((x) => x * s), 14);
    // the end wings come forward and make the U shape
    const [e, f] = s > 0 ? [25, 38] : [-38, -25];
    wing(at(0, 0, 15), e, f, [28, 31.5, 35].map((x) => x * s), 29);
    const inner = new THREE.Matrix4().makeRotationY(-s * PI / 2).setPosition(s * 25, 0, 7.5);
    const outer = new THREE.Matrix4().makeRotationY(s * PI / 2).setPosition(s * 38, 0, 0.5);
    for (const [Q, half, xs] of [[inner, 7.5, [-4.6, -1.2, 2.2, 5.4]], [outer, 14.5, [-11, -7, -3, 1, 5, 9, 12]]]) {
      box(M.sand, Q, 0, 4.75, 0.06, half * 2, 0.42, 0.24); box(M.sand, Q, 0, 8.75, 0.12, half * 2, 0.55, 0.4); box(M.sand, Q, 0, 9.15, 0.3, half * 2, 0.26, 0.8);
      box(M.sand, Q, 0, TOP + 0.1, 0.1, half * 2, 0.34, 0.5); box(M.sandDark, Q, 0, TOP + 0.36, 0.16, half * 2, 0.2, 0.7);
      xs.forEach((x) => { sash(Q, x, 1.45, 1.55, 2.75); sash(Q, x, 5.45, 1.55, 2.5); sash(Q, x, 10, 1.6, 1.9); });
    }
  }
  for (const s of [-1, 1]) { const x = (a, b) => (s > 0 ? [a, b] : [-b, -a]); hip(scene, M.slate, null, ...x(4, 37), -14.6, 0.7, TOP + 0.5, 4.3); hip(scene, M.slate, null, ...x(24.4, 38.6), -14.6, 15.7, TOP + 0.52, 4.6); }
  // centre block
  const Z = 1.6, P = at(0, 0, Z);
  block(scene, M.iron, P, 0, 6.6, -8, 18.4, 13.2, 16);
  block(scene, M.sand, P, 0, 4.35, 0.05, 13.4, 8.7, 0.5, 4);           // smooth stone behind the columns
  for (const s of [-1, 1]) { box(M.sand, P, s * 8.6, 6.5, 0.12, 1.2, 13, 0.4); for (let j = 0; j < 15; j++) box(M.sandDark, P, s * 8.6, 0.8 + j * 0.86, 0.34, 1.24, 0.05, 0.03); }
  const F = at(0, 0, Z + 0.32);
  const bays = [-4, 0, 4], cols = [-6, -2, 2, 6];
  bays.forEach((x) => {
    // red double doors with a glazed transom and white frame
    box(M.white, F, x, 2.35, 0.06, 2.3, 3.9, 0.14); box(M.lit2, F, x, 3.72, 0.13, 1.9, 0.85, 0.05); box(M.white, F, x, 3.72, 0.17, 0.07, 0.85, 0.05);
    for (const q of [-1, 1]) { box(M.red, F, x + q * 0.48, 1.82, 0.15, 0.9, 2.65, 0.08); box(M.lit, F, x + q * 0.48, 2.5, 0.2, 0.5, 0.75, 0.03); box(M.gold, F, x + q * 0.12, 1.75, 0.22, 0.05, 0.5, 0.06); }
    sash(F, x, 5.35, 1.65, 2.6, 4, 4, true);
    sash(F, x, 10.0, 1.65, 1.95, 4, 4, true);
  });
  // four giant columns with scrolled capitals, entablature blocks and urns
  const shaft = []; for (let i = 0; i <= 14; i++) { const t = i / 14; shaft.push(new THREE.Vector2(0.62 - 0.11 * t * t, t * 6.7)); }
  cols.forEach((x) => {
    const C = at(x, 0.7, Z + 1.35);
    box(M.sand, C, 0, 0.2, 0, 1.6, 0.4, 1.6);
    const base = new THREE.TorusGeometry(0.66, 0.14, 10, 28); base.rotateX(PI / 2); base.translate(0, 0.5, 0); add(scene, base, M.sand, C);
    const g = new THREE.LatheGeometry(shaft, 28); g.translate(0, 0.55, 0); add(scene, g, M.sand, C);
    box(M.sand, C, 0, 7.42, 0, 1.4, 0.22, 1.25);
    for (const q of [-1, 1]) { const v = new THREE.CylinderGeometry(0.27, 0.27, 1.15, 18); v.rotateX(PI / 2); v.translate(q * 0.58, 7.2, 0); add(scene, v, M.sand, C); const e = new THREE.TorusGeometry(0.15, 0.045, 8, 18); e.translate(q * 0.58, 7.2, 0.6); add(scene, e, M.sandDark, C); }
    box(M.sand, C, 0, 7.9, 0, 1.5, 0.75, 1.5); box(M.sand, C, 0, 8.38, 0.08, 1.95, 0.26, 1.95); box(M.snow, C, 0, 8.56, 0.08, 1.8, 0.14, 1.8);
    const urn = [[0.02, 0], [0.34, 0], [0.34, 0.14], [0.14, 0.3], [0.18, 0.44], [0.46, 0.86], [0.5, 1.06], [0.36, 1.16], [0.4, 1.24], [0.2, 1.44], [0.09, 1.52], [0.1, 1.7], [0.02, 1.82]].map(([a, b]) => new THREE.Vector2(a, b));
    const u = new THREE.LatheGeometry(urn, 22); u.translate(0, 8.55, 0.05); add(scene, u, M.sandDark, C);
  });
  box(M.sand, P, 0, 8.75, 0.35, 13.8, 0.75, 0.9); box(M.sand, P, 0, 9.18, 0.5, 14.2, 0.24, 1.2); box(M.snow, P, 0, 9.38, 0.48, 14, 0.18, 1.05);
  // name band. Plain lettering only, no crest
  // pediment
  const eave = 12.75, ph = 4.1, hw = 9.7;
  box(M.sand, P, 0, eave, 0.2, hw * 2, 0.5, 0.8); box(M.sandDark, P, 0, eave + 0.32, 0.35, hw * 2 + 0.4, 0.2, 1.15);
  const tri = new THREE.Shape(); tri.moveTo(-hw, 0); tri.lineTo(hw, 0); tri.lineTo(0, ph); tri.closePath();
  const tg = new THREE.ExtrudeGeometry(tri, { depth: 12, bevelEnabled: false }); tg.translate(0, eave + 0.4, -11.8); add(scene, tg, M.iron, P);
  const L = Math.hypot(hw, ph), an = Math.atan2(ph, hw);
  for (const s of [-1, 1]) {
    box(M.sand, P, s * hw / 2, eave + 0.45 + ph / 2 + 0.1, 0.45, L + 0.5, 0.42, 0.95, -s * an);
    box(M.sandDark, P, s * hw / 2, eave + 0.78 + ph / 2 + 0.12, 0.6, L + 0.8, 0.16, 1.25, -s * an);
    box(M.snow, P, s * hw / 2, eave + 0.95 + ph / 2 + 0.12, -5.4, L + 0.6, 0.26, 12.8, -s * an);
    // carved swags either side of the round window
    const sw = new THREE.TorusGeometry(0.85, 0.17, 8, 22, PI); sw.rotateZ(PI); sw.scale(1.15, 0.6, 1); sw.translate(s * 2.75, eave + 1.62, 0.3); add(scene, sw, M.sand, P);
    for (const q of [-1, 1]) { const k = new THREE.SphereGeometry(0.24, 12, 10); k.translate(s * 2.75 + q * 0.98, eave + 1.62, 0.32); add(scene, k, M.sand, P); }
  }
  const ring = new THREE.TorusGeometry(0.82, 0.16, 12, 40); ring.translate(0, eave + 1.75, 0.32); add(scene, ring, M.white, P);
  const eye = new THREE.CircleGeometry(0.74, 32); eye.translate(0, eave + 1.75, 0.27); add(scene, eye, M.lit2, P);
  for (const a of [0, PI / 3, -PI / 3]) box(M.white, P, 0, eave + 1.75, 0.32, 0.07, 1.5, 0.05, a);
  // steps, cheek walls and rails
  for (let i = 0; i < 5; i++) box(i % 2 ? M.sandDark : M.sand, P, 0, 0.62 - i * 0.14, 1.5 + i * 0.42, 15 + i * 0.5, 0.16, 3.2);
  for (const s of [-1, 1]) { box(M.black, P, s * 2, 1.35, 3.6, 0.07, 0.07, 3, 0, 0, 0.32); for (let j = 0; j < 4; j++) box(M.black, P, s * 2, 1.2 - j * 0.24, 2.5 + j * 0.75, 0.06, 1, 0.06); }

  // tower: square rubble base, tall octagon, clock octagon, ribbed dome
  const T = at(0, 0, -5.2);
  block(scene, M.iron, T, 0, 15.6, 0, 9.4, 6, 9.4); box(M.sand, T, 0, 18.7, 0, 9.9, 0.4, 9.9); box(M.sandDark, T, 0, 19.0, 0, 9.2, 0.3, 9.2);
  for (const q of [-1, 1]) for (const r of [-1, 1]) box(M.sand, T, q * 4.5, 15.6, r * 4.5, 0.7, 6, 0.7);
  const oct = (r, y, h, mat = M.sand, r2 = r) => { const k = Math.cos(PI / 8), g = new THREE.CylinderGeometry(r2 / k, r / k, h, 8); g.rotateY(PI / 8); g.translate(0, y + h / 2, 0); add(scene, g, mat, T); };
  oct(4.15, 19.1, 0.7); oct(3.75, 19.8, 6); oct(4.05, 25.6, 0.3); oct(4.3, 25.9, 0.28, M.sandDark); oct(3.7, 26.1, 0.3); oct(3.55, 26.2, 3.1); oct(3.85, 29.2, 0.28); oct(4.05, 29.45, 0.24, M.sandDark);
  const clock = tex(512, 512, (g, w) => {
    const c = w / 2; g.fillStyle = '#e8dcc0'; g.fillRect(0, 0, w, w); g.translate(c, c); g.strokeStyle = g.fillStyle = '#1b1a1d';
    g.lineWidth = 12; g.beginPath(); g.arc(0, 0, 238, 0, 7); g.stroke();
    for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * PI / 6); g.fillRect(-9, -218, 18, i % 3 ? 46 : 74); g.restore(); }
    const hand = (a, l, t) => { g.save(); g.rotate(a); g.fillRect(-t / 2, -l, t, l + 34); g.restore(); };
    hand(PI * 1.5, 128, 22); hand(0, 192, 14); g.beginPath(); g.arc(0, 0, 18, 0, 7); g.fill();   // nine o'clock: match time
  });
  const dial = new THREE.MeshStandardMaterial({ map: clock, emissive: '#ffd890', emissiveMap: clock, emissiveIntensity: 0.2, roughness: 0.4 });
  for (let k = 0; k < 8; k++) {
    const F8 = (r) => new THREE.Matrix4().makeRotationY(k * PI / 4).multiply(at(0, 0, r)).premultiply(T);
    if (k % 2 === 0) {
      sash(F8(3.76), 0, 20.9, 1.15, 3.7, 3, 6, true); box(M.sandDark, F8(3.76), 0, 24.85, 0.08, 1.7, 0.2, 0.2);
      const d = new THREE.CircleGeometry(1.12, 40); d.translate(0, 27.75, 0.06); add(scene, d, dial, F8(3.55));
      const r = new THREE.TorusGeometry(1.17, 0.12, 10, 40); r.translate(0, 27.75, 0.08); add(scene, r, M.sandDark, F8(3.55));
    } else { box(M.sandDark, F8(3.76), 0, 22.7, 0.04, 1.6, 4.1, 0.08); box(M.sand, F8(3.76), 0, 22.7, 0.08, 1.25, 3.75, 0.08); box(M.sandDark, F8(3.55), 0, 27.75, 0.05, 1.7, 2, 0.08); }
  }
  const dome = []; for (let i = 0; i <= 26; i++) { const a = i / 26 * PI / 2; dome.push(new THREE.Vector2(Math.max(0.03, 3.75 * Math.cos(a) ** 0.85), 29.7 + 4 * Math.sin(a))); }
  add(scene, new THREE.LatheGeometry(dome, 48), M.lead, T);
  const curve = new THREE.CatmullRomCurve3(dome.filter((_, i) => i % 2 === 0).map((p) => new THREE.Vector3(p.x + 0.03, p.y, 0)));
  for (let k = 0; k < 16; k++) { const g = new THREE.TubeGeometry(curve, 18, k % 2 ? 0.05 : 0.1, 6); g.rotateY(k * PI / 8 + PI / 16); add(scene, g, M.lead, T); }
  for (const [r, y, m] of [[0.42, 33.75, M.lead], [0.24, 34.25, M.verdigris], [0.13, 34.7, M.verdigris]]) { const g = new THREE.SphereGeometry(r, 16, 12); g.translate(0, y, 0); add(scene, g, m, T); }
  box(M.verdigris, T, 0, 35.4, 0, 0.09, 1.9, 0.09); for (const a of [0, PI / 2]) box(M.verdigris, T, 0, 35.2, 0, 1.5, 0.06, 0.06, 0, a);
  const bird = new THREE.Shape(); [[-0.9, 0.1], [-0.35, 0], [0.3, 0.05], [0.75, 0.55], [0.5, 0.55], [0.3, 0.95], [0.05, 0.45], [-0.5, 0.5], [-1, 0.85]].forEach(([x, y], i) => (i ? bird.lineTo(x, y) : bird.moveTo(x, y)));
  const bg = new THREE.ExtrudeGeometry(bird, { depth: 0.06, bevelEnabled: false }); bg.rotateY(-0.5); bg.translate(0, 36.2, 0); add(scene, bg, M.verdigris, T);
}

// ---------- Killam Memorial Library ----------
function killam(scene, P) {
  const N = 7, pw = 8.6, W = N * pw, D = 46, y0 = 7.2, H = 14.6;
  block(scene, M.black, P, 0, y0 + H / 2, -D / 2, W - 0.8, H, D - 0.8);          // dark core shows in the joints
  const side = (Q, n) => {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * pw;
      block(scene, M.panel, Q, x, y0 + H / 2 + 0.3, -0.1, pw - 0.42, H - 0.6, 0.8, 14.2);  // hanging aggregate panel
      box(M.fin, Q, x, y0 + H + 0.06, 0.02, pw - 0.42, 0.14, 0.9);                       // pale top edge
      // stepped smooth concrete crown, every other block a little prouder
      const up = i % 2; block(scene, M.crown, Q, x, y0 + H + 1.75 + up * 0.25, -1.1 + up * 0.35, pw - 0.16, 3 + up * 0.5, 2.6, 6);
    }
    for (let i = 0; i <= n; i++) { const x = (i - n / 2) * pw; box(M.black, Q, x, y0 + H / 2, 0.18, 0.12, H, 0.2); if (i && i < n) box(M.crown, Q, x, y0 + 0.75, 0.42, 0.62, 1.9, 0.75); }
    box(M.fin, Q, 0, y0 - 0.1, -0.1, n * pw, 0.5, 1.1); box(M.crown, Q, 0, y0 - 0.55, -1.1, n * pw, 0.55, 1.8, 0, 0, 0.32);  // lip and sloped soffit
  };
  side(P, N);
  const turn = (s) => P.clone().multiply(new THREE.Matrix4().makeRotationY(s * PI / 2).setPosition(s * W / 2, 0, -D / 2));
  side(turn(1), 5); side(turn(-1), 5);
  block(scene, M.snow, P, 0, y0 + H + 1.8, -D / 2, W - 5, 0.8, D - 5);
  // glass roof over the atrium
  for (let i = -3; i <= 3; i++) box(M.lit2, P, i * 2.6, y0 + H + 2.2, -D / 2, 2.4, 0.3, 17, i * -0.05);
  // recessed glazed floor under the overhang, with square piers
  block(scene, M.dark, P, 0, 5.4, -D / 2 - 1, W - 5, 2.6, D - 7);
  for (let i = -13; i <= 13; i++) { if (i % 4 === 1) box(M.lit, P, i * 2.1, 5.4, 2.0 - 0.5 - 1, 1.9, 1.5, 0.1); box(M.black, P, i * 2.1 + 1.05, 5.4, 0.62, 0.1, 2.3, 0.1); }
  for (let i = 0; i <= N; i++) box(M.crown, P, (i - N / 2) * pw * 0.94, 5.4, 0.2, 0.9, 2.6, 0.9);
  // podium: concrete band, rubble stone wall, glazed entrance on the right
  const F = P.clone().multiply(at(0, 0, 4.6));
  block(scene, M.crown, F, 2, 3.65, -5, W - 8, 1, 10.6, 6); block(scene, M.ashlar, F, -8, 1.6, -5, 26, 3.2, 10);
  block(scene, M.black, F, 17, 1.6, -5.4, 24, 3.2, 9);
  for (let i = 0; i < 9; i++) { box(i % 3 === 1 ? M.lit : M.lit2, F, 6.6 + i * 2.6, 1.7, -0.86, 2.3, 2.7, 0.08); box(M.black, F, 7.9 + i * 2.6, 1.6, -0.75, 0.16, 3.2, 0.2); }
  box(M.crown, F, 5, 1.6, 0.1, 1.2, 3.2, 1.2); box(M.crown, F, 29.4, 1.6, 0.1, 1.2, 3.2, 1.2);
  for (let i = -10; i < 12; i++) box(M.black, F, i * 2.4, 4.6, 0.15, 0.05, 0.9, 0.05); box(M.black, F, 1, 5.05, 0.15, 53, 0.06, 0.06);
  // the big outdoor stair on the left
  for (let i = 0; i < 20; i++) block(scene, M.crown, F, -26.5, (i + 1) * 0.1, 3.4 - i * 0.5, 8, (i + 1) * 0.2, 0.52, 4);
  for (const s of [-1, 1]) box(M.fin, F, -26.5 + s * 4.3, 2.6, -1.2, 0.5, 0.9, 11.4, 0, 0, 0.38);
  // free-standing sign
  const sign = tex(1024, 200, (g, w, h) => { g.fillStyle = '#efebe2'; g.fillRect(0, 0, w, h); g.fillStyle = '#23242a'; g.font = '700 78px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('KILLAM MEMORIAL LIBRARY', w / 2, h / 2 + 4, w - 60); });
  const sg = new THREE.PlaneGeometry(9, 1.76); sg.translate(3, 1.75, 6.33); add(scene, sg, new THREE.MeshStandardMaterial({ map: sign, emissive: '#fff', emissiveMap: sign, emissiveIntensity: 0.06 }), F);
  box(M.crown, F, 3, 1.35, 6, 9.8, 2.7, 0.6);
  // round planter and the coloured Muskoka chairs
  const pl = new THREE.CylinderGeometry(6, 6, 0.9, 48); pl.translate(-14, 0.45, 9); add(scene, pl, M.crown, F); const ps = new THREE.SphereGeometry(5.7, 48, 8, 0, PI * 2, 0, PI / 2); ps.scale(1, 0.08, 1); ps.translate(-14, 0.88, 9); add(scene, ps, M.snow, F); cap(F, 3, 2.68, 6, 9.6, 0.24, 0.56);
  for (let i = 0; i < 9; i++) chair(F.clone().multiply(at(12 + i * 1.9, 0, 7.2 + (i % 2) * 1.3, R(-0.4, 0.4))), M.chairs[i % 5]);
}
function chair(P, m) {
  box(m, P, 0, 0.42, 0.1, 0.62, 0.06, 0.72, 0, 0, 0.16); cap(P, 0, 0.44, 0.1, 0.6, 0.13, 0.7, 0, 0, 0.16);
  for (let i = -2; i <= 2; i++) box(m, P, i * 0.14, 0.86 + (2 - Math.abs(i)) * 0.05, -0.42, 0.125, 1.05 + (2 - Math.abs(i)) * 0.1, 0.04, 0, 0, -0.32);
  for (const s of [-1, 1]) { box(m, P, s * 0.42, 0.62, 0.05, 0.15, 0.05, 0.9); box(m, P, s * 0.38, 0.31, 0.42, 0.07, 0.62, 0.1); box(m, P, s * 0.33, 0.26, -0.1, 0.06, 0.09, 1.1, 0, 0, 0.3); }
}

// ---------- Student Union Building ----------
function sub(scene, P) {
  const bays = 9, bw = 6, W = bays * bw, D = 34, fh = 4.1, floors = 4, H = floors * fh;
  block(scene, M.ashlar, P, 0, H / 2, -D / 2, W, H, D);
  const side = (Q, n, front) => {
    for (let f = 0; f < floors; f++) {
      const y = f * fh;
      // deep, stained concrete band at every floor
      if (f) block(scene, M.weather, Q, 0, y + 0.1, 0.35, n * bw + 0.9, 1.25, 1.1, 7);
      for (let b = 0; b < n; b++) {
        const x = (b - (n - 1) / 2) * bw;
        if (front && ((b >= 1 && b <= 5 && f < 3))) continue;                      // behind the glass box and the doors
        for (const q of [-1.35, 1.35]) { // pairs of narrow windows
          const on = (wn++ * 31) % 10 < 4; box(on ? M.lit : M.dark, Q, x + q, y + 2.35, 0.05, 0.95, 2.55, 0.08); box(M.metal, Q, x + q, y + 1.75, 0.12, 0.95, 0.09, 0.08);
          for (const s of [-1, 1]) box(M.metal, Q, x + q + s * 0.5, y + 2.35, 0.1, 0.08, 2.55, 0.12);
        }
      }
      for (let b = 0; b <= n; b++) if (!(front && b >= 2 && b <= 5 && f < 3)) box(M.fin, Q, (b - n / 2) * bw, y + 2.35, 0.32, 0.62, fh - 0.9, 0.7);
    }
    block(scene, M.weather, Q, 0, H + 0.1, 0.45, n * bw + 1.3, 1.5, 1.3, 7); box(M.snow, Q, 0, H + 0.94, 0.36, n * bw + 1.1, 0.2, 1.1);
  };
  side(P, bays, true);
  for (const s of [-1, 1]) side(P.clone().multiply(new THREE.Matrix4().makeRotationY(s * PI / 2).setPosition(s * W / 2, 0, -D / 2)), 5, false);
  block(scene, M.snow, P, 0, H + 0.8, -D / 2, W - 1, 0.5, D - 1); cap(P, 6, H + 3.68, -D / 2, 15.8, 0.4, 10.8);
  block(scene, M.weather, P, 6, H + 2.2, -D / 2, 16, 3, 11, 7);
  // two-storey glass box floating over the entrance
  const gx = -5.9, gw = 28.6, gy = 4.75, gh = 7.1, gd = 4.6, G = P.clone().multiply(at(gx, 0, 0));
  block(scene, M.glass, G, 0, gy + gh / 2, gd / 2 - 0.1, gw - 0.2, gh - 0.1, gd - 0.2);
  box(M.metal, G, 0, gy - 0.1, gd / 2, gw + 0.4, 0.28, gd + 0.3); box(M.metal, G, 0, gy + gh + 0.08, gd / 2, gw + 0.4, 0.24, gd + 0.3); box(M.snow, G, 0, gy + gh + 0.32, gd / 2, gw, 0.26, gd);
  const cols = 12, cw = gw / cols;
  for (let i = 0; i < cols; i++) {
    const x = -gw / 2 + cw * (i + 0.5);
    box(M.teal, G, x, gy + gh - 0.85, gd, cw - 0.1, 1.45, 0.08); box(M.teal, G, x, gy + 0.6, gd, cw - 0.1, 0.95, 0.08);
    // rooms behind the glass: a brighter ceiling, a darker lower half and people at the window
    box(M.room[(i * 5) % 3], G, x, gy + 4.4, gd - 0.08, cw - 0.1, 2.3, 0.06); box(M.room[1 + (i % 2)], G, x, gy + 2.2, gd - 0.08, cw - 0.1, 2.2, 0.06);
    if (i % 3 !== 1) box(M.lamp, G, x, gy + 5.2, gd - 0.03, cw * 0.55, 0.09, 0.06);
    if (i % 4 === 1) { box(M.black, G, x - 0.3, gy + 1.75, gd - 0.03, 0.46, 1.3, 0.05); box(M.black, G, x - 0.3, gy + 2.58, gd - 0.03, 0.28, 0.3, 0.05); }
  }
  for (let i = 0; i <= cols; i++) box(M.black, G, -gw / 2 + cw * i, gy + gh / 2, gd + 0.05, 0.11, gh, 0.14);
  for (const y of [1.12, 5.6]) box(M.black, G, 0, gy + y, gd + 0.05, gw, 0.09, 0.13);
  for (const s of [-1, 1]) for (let j = 0; j < 3; j++) { const z = 0.8 + j * 1.5; box(M.teal, G, s * gw / 2, gy + gh - 0.85, z, 0.08, 1.45, 1.4); box(M.teal, G, s * gw / 2, gy + 0.6, z, 0.08, 0.95, 1.4); box(M.black, G, s * (gw / 2 + 0.03), gy + gh / 2, z + 0.75, 0.12, gh, 0.1); }
  // silver tower strip beside the box, and the entrance below it
  box(M.metal, P, 9.3, 7.7, 0.6, 1.7, 9.4, 0.9);
  block(scene, M.fin, G, 0, 2.2, 0.35, gw, 4.4, 0.5, 5);
  for (const [x, n] of [[-9.6, 2], [-2.6, 4], [8, 4]]) for (let i = 0; i < n; i++) { const u = x + (i - (n - 1) / 2) * 1.75; box(M.lit, G, u, 1.55, 0.64, 1.45, 2.8, 0.08); for (const s of [-1, 1]) box(M.metal, G, u + s * 0.78, 1.5, 0.68, 0.14, 3, 0.14); box(M.metal, G, u, 3.0, 0.68, 1.7, 0.14, 0.14); box(M.black, G, u + 0.5, 1.4, 0.76, 0.06, 0.6, 0.06); }
  for (const x of [-13, -6, 2.6]) box(M.metal, G, x, 2.3, 2.6, 0.9, 4.6, 0.9);
  for (let i = 0; i < 10; i++) box(M.lamp, G, -12.5 + i * 2.8, gy - 0.27, 2.6, 0.28, 0.05, 0.28);
  for (let i = 0; i < 7; i++) { const b = new THREE.CylinderGeometry(0.16, 0.16, 1.1, 12); b.translate(-15 + i * 4.4, 0.55, 8.6); add(scene, b, M.black, G); }
}

// ---------- the Hello Tiger mascot, a gold statue in the middle of the quad ----------
function heart(scene) {
  const g = new THREE.Group(), K = 1 / 24;
  // same numbers as the logo file: a 120 x 120 drawing
  const X = (x) => (x - 60) * K, Y = (y) => (63 - y) * K;
  const path = (d) => {
    const s = new THREE.Shape(), n = d.match(/[MLCZ]|-?[\d.]+/g); let c = '', i = 0;
    const v = () => parseFloat(n[i++]);
    while (i < n.length) {
      if (/[MLCZ]/.test(n[i])) c = n[i++];
      if (c === 'M') { s.moveTo(X(v()), Y(v())); c = 'L'; } else if (c === 'L') s.lineTo(X(v()), Y(v()));
      else if (c === 'C') s.bezierCurveTo(X(v()), Y(v()), X(v()), Y(v()), X(v()), Y(v())); else break;
    }
    return s;
  };
  const oval = (x, y, rx, ry) => { const s = new THREE.Shape(); s.absellipse(X(x), Y(y), rx * K, ry * K, 0, PI * 2); return s; };
  const slab = (s, depth, bevel, mat, z = 0) => { const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 24 }); geo.translate(0, 0, z - depth / 2); const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); };
  const dark = new THREE.MeshStandardMaterial({ color: '#241a05', roughness: 0.45, side: THREE.DoubleSide }), cream = new THREE.MeshStandardMaterial({ color: '#fff3d6', roughness: 0.5, emissive: '#6b5a30', emissiveIntensity: 0.5, side: THREE.DoubleSide }); dark.userData.snow = cream.userData.snow = 0;
  const face = path('M60 107 C41 93 13 74 13 46 C13 30 25 19 39 19 C49 19 56 24 60 33 C64 24 71 19 81 19 C95 19 107 30 107 46 C107 74 79 93 60 107 Z');
  slab(face, 0.7, 0.16, M.gold);
  for (const x of [26, 94]) slab(oval(x, 24, 12, 12), 0.36, 0.12, M.gold);
  const marks = [oval(41, 55, 6, 7.5), oval(79, 55, 6, 7.5), path('M56.5 36 L63.5 36 L60 50 Z'), path('M44.5 27 L50.5 31 L51 42 C47 39 44.5 34 44.5 27 Z'), path('M75.5 27 L69.5 31 L69 42 C73 39 75.5 34 75.5 27 Z'),
    path('M13 42 C19 42 24 44 28 48 C22 50 18 50 13 49 Z'), path('M107 42 C101 42 96 44 92 48 C98 50 102 50 107 49 Z'), path('M16 60 C22 59 28 60 33 64 C28 67 23 67 18 66 Z'), path('M104 60 C98 59 92 60 87 64 C92 67 97 67 102 66 Z'), path('M27 77 C32 75 36 75 40 78 C37 82 34 83 31 82 Z'), path('M93 77 C88 75 84 75 80 78 C83 82 86 83 89 82 Z')];
  const nose = path('M60 77 C55 74 52 71 52 68 C52 63 58 63 60 67 C62 63 68 63 68 68 C68 71 65 74 60 77 Z'), smile = path('M49 81 C49 89 58 90 60 85 C62 90 71 89 71 81 L68 81 C68 86 62 86 61.5 81 L58.5 81 C58 86 52 86 52 81 Z');
  for (const f of [-1, 1]) {
    const flat = (s, mat, z) => { const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 20), mat); m.position.z = f * z; g.add(m); };
    marks.forEach((s) => flat(s, dark, 0.53)); flat(oval(60, 81, 20, 14), cream, 0.525); flat(nose, dark, 0.54); flat(smile, dark, 0.54);
    for (const x of [26, 94]) flat(oval(x, 23, 6, 6), dark, 0.32);
    for (const x of [43.5, 81.5]) flat(oval(x, 52, 2.2, 2.2), cream, 0.55);
  }
  scene.add(g); return g;
}

// a leafless tree: every branch splits, and the snow shader leaves a white line along the top of each
function bareTree(P, k, deep) {
  const q = new THREE.Quaternion();
  const go = (p, d, l, r, n) => {
    const e = p.clone().addScaledVector(d, l);
    put(G.twig, M.bark, new THREE.Matrix4().compose(p.clone().add(e).multiplyScalar(0.5), q.setFromUnitVectors(UP, d), new V3(r, l * 1.04, r)).premultiply(P));
    if (n) for (let i = 0; i < (n === deep ? 4 : n > 2 ? 2 : 3); i++) go(e, d.clone().add(new V3(R(-0.85, 0.85), R(-0.08, 0.42), R(-0.85, 0.85))).normalize(), l * R(0.62, 0.84), Math.max(0.035, r * 0.6), n - 1);
  };
  go(new V3(), UP, 2.5 * k, 0.55 * k, deep);
}
function fir(scene, P, k) {
  for (let i = 0; i < 8; i++) {
    const r = (3 - i * 0.35) * k, g = new THREE.ConeGeometry(r, 2.3 * k, 26, 3, true), p = g.attributes.position;
    for (let j = 0; j < p.count; j++) { const n = j % 27 % 26, f = 1 + (n % 2 ? 0.1 : -0.14) + 0.12 * Math.sin(n * 2.7 + i); if (j > 53) p.setXYZ(j, p.getX(j) * f, p.getY(j) - (n % 2 ? 0.28 : 0) * k, p.getZ(j) * f); }
    g.computeVertexNormals(); g.translate(0, (1.6 + i * 1.12) * k, 0); add(scene, g, M.pine, P);
  }
  box(M.bark, P, 0, 0.6 * k, 0, 0.5 * k, 1.4 * k, 0.5 * k);
}

// ---------- things on the ground ----------
const UP = new V3(0, 1, 0);
function bench(P) {
  for (let i = 0; i < 5; i++) box(M.wood, P, 0, 0.5, -0.26 + i * 0.13, 2.1, 0.05, 0.1);
  cap(P, 0, 0.5, 0.02, 2.08, 0.17, 0.62); cap(P, 0, 1.13, -0.47, 2.1, 0.1, 0.12);
  for (let i = 0; i < 4; i++) box(M.wood, P, 0, 0.68 + i * 0.14, -0.36 - i * 0.035, 2.1, 0.1, 0.045, 0, 0, -0.24);
  for (const s of [-1, 1]) { box(M.black, P, s * 0.92, 0.25, 0.24, 0.07, 0.5, 0.07); box(M.black, P, s * 0.92, 0.55, -0.4, 0.07, 1.15, 0.07, 0, 0, -0.2); box(M.black, P, s * 0.92, 0.47, -0.05, 0.07, 0.06, 0.66); box(M.black, P, s * 0.92, 0.78, -0.06, 0.09, 0.05, 0.62); box(M.black, P, s * 0.92, 0.64, 0.23, 0.06, 0.3, 0.06); }
}
function table(P) {
  cap(P, 0, 0.76, 0, 2.38, 0.2, 0.9); for (const s of [-1, 1]) cap(P, 0, 0.47, s * 0.82, 2.38, 0.14, 0.3);
  for (let i = 0; i < 6; i++) box(M.wood, P, 0, 0.76, -0.38 + i * 0.15, 2.4, 0.05, 0.13);
  for (const s of [-1, 1]) { for (let i = 0; i < 2; i++) box(M.wood, P, 0, 0.46, s * (0.75 + i * 0.15), 2.4, 0.05, 0.13); box(M.wood, P, s * 0.85, 0.42, 0, 0.09, 0.09, 1.75); for (const q of [-1, 1]) box(M.wood, P, s * 0.85, 0.38, q * 0.42, 0.09, 0.95, 0.1, 0, 0, q * 0.5); }
}
function bike(P, m) {
  for (const x of [-0.52, 0.52]) put(G.wheel, M.black, P.clone().multiply(mat4(x, 0.36, 0, 1)));
  const tube = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0); box(m, P, (x0 + x1) / 2, (y0 + y1) / 2, 0, L, 0.045, 0.045, Math.atan2(y1 - y0, x1 - x0)); };
  tube(-0.52, 0.36, -0.08, 0.34); tube(-0.08, 0.34, 0.36, 0.82); tube(-0.2, 0.8, 0.36, 0.82); tube(-0.52, 0.36, -0.2, 0.8); tube(-0.08, 0.34, -0.22, 0.92); tube(0.52, 0.36, 0.33, 0.98);
  box(M.black, P, -0.23, 0.95, 0, 0.26, 0.05, 0.12); box(M.black, P, 0.33, 1, 0, 0.05, 0.04, 0.5);
}
function car(P, c) { cap(P, 0, 1.4, -0.2, 1.56, 0.24, 1.95); cap(P, 0, 0.9, 1.5, 1.66, 0.16, 1.15); box(c, P, 0, 0.62, 0, 1.8, 0.62, 4.3); box(M.dark, P, 0, 1.12, -0.15, 1.6, 0.5, 2.3); box(c, P, 0, 1.4, -0.2, 1.5, 0.07, 1.9); for (const x of [-0.85, 0.85]) for (const z of [-1.35, 1.35]) put(G.cyl, M.black, P.clone().multiply(mat4(x, 0.33, z, 0.66, 0.22, 0.66, 0, 0, PI / 2))); }
function goal(P, w, h) {
  for (const s of [-1, 1]) { put(G.cyl, M.pale, P.clone().multiply(mat4(s * w / 2, h / 2, 0, 0.14, h, 0.14))); box(M.pale, P, s * w / 2, 0.06, -1.1, 0.09, 0.09, 2.2); box(M.pale, P, s * w / 2, h / 2, -1.65, 0.07, h * 1.12, 0.07, 0, 0, 0.42); }
  box(M.pale, P, 0, h, 0, w + 0.14, 0.14, 0.14); box(M.pale, P, 0, 0.06, -2.2, w, 0.09, 0.09);
}
const nets = [];
function net(scene, P, w, h) { const g = new THREE.PlaneGeometry(w, Math.hypot(h, 2.1), Math.round(w * 3), Math.round(h * 4)); g.rotateX(0.72); g.translate(0, h / 2, -1.12); g.applyMatrix4(P); const m = new THREE.Mesh(g, M.net); scene.add(m); nets.push(m); }

// ---------- leafy trees: a trunk and a cloud of leaf cards ----------
function leaves() {
  const t = tex(256, 256, (g, w) => { for (let i = 0; i < 150; i++) { const a = rnd() * 7, r = Math.sqrt(rnd()) * w * 0.4, l = R(0.5, 1); g.save(); g.translate(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r); g.rotate(rnd() * 7); g.fillStyle = `rgb(${(150 + 100 * l) | 0},${(165 + 90 * l) | 0},${(120 + 80 * l) | 0})`; g.beginPath(); g.ellipse(0, 0, R(9, 17), R(5, 8), 0, 0, 7); g.fill(); g.restore(); } });
  M.leaf = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85 });
  M.far = new THREE.MeshStandardMaterial({ roughness: 1 }); M.far.userData.flat = true; M.far.userData.snow = 0.66;
  // far bare trees are two crossed pictures of branches, white along the top
  const limbs = tex(256, 256, (g, w) => { const go = (x, y, a, l, t) => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.lineCap = 'round'; for (const [c, o, f] of [['#dcd3ca', 0, 1], ['#fff', -t * 0.3, 0.5]]) { g.strokeStyle = c; g.lineWidth = t * f; g.beginPath(); g.moveTo(x, y + o); g.lineTo(X, Y + o); g.stroke(); } if (t > 1.7) for (let i = 0; i < 3; i++) go(X, Y, a + R(-0.75, 0.75), l * R(0.66, 0.86), t * 0.66); }; go(w / 2, w, -PI / 2, 58, 13); }); limbs.wrapS = limbs.wrapT = THREE.ClampToEdgeWrapping;
  M.bare = new THREE.MeshStandardMaterial({ map: limbs, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 1 }); M.bare.userData.flat = true; M.bare.userData.snow = 0;
  M.grass = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 }); M.grass.userData.flat = true; M.leaf.userData.snow = 0.9; M.grass.userData.snow = 0.5;
  // blades and leaves are lit the same from both sides, or half of them turn black
  for (const m of [M.grass, M.leaf]) m.onBeforeCompile = (h) => { h.fragmentShader = h.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
}
const GREENS = ['#3d5236', '#344a30', '#475a3a', '#2e4230', '#55603f'].map((c) => new THREE.Color(c)), WOODS = ['#5d534c', '#6b5f55', '#4f4a47', '#2f4638', '#3a5141', '#746a62'].map((c) => new THREE.Color(c));
const bush = (x, z, r, c = GREENS) => { const pick = c[(rnd() * c.length) | 0], q = new THREE.Quaternion();
  for (let i = 0; i < 34; i++) { const n = new V3(R(-1, 1), R(0, 1), R(-1, 1)).normalize(), k = R(0.42, 0.7) * r; q.setFromUnitVectors(new V3(0, 0, 1), n.clone().add(new V3(R(-0.4, 0.4), R(0, 0.5), R(-0.4, 0.4))).normalize()); put(G.card, M.leaf, new THREE.Matrix4().compose(new V3(x + n.x * r, 0.2 + n.y * r * 0.95, z + n.z * r), q, new V3(k, k, k)), pick.clone().multiplyScalar(R(0.7, 1.05))); }
  for (let i = 0; i < 4; i++) put(G.blob, M.far, mat4(x + R(-r, r) * 0.6, r * 0.45, z + R(-r, r) * 0.6, r * R(0.6, 0.9), r * R(0.5, 0.8), r * R(0.6, 0.9), 0, rnd() * 6), c[(rnd() * c.length) | 0].clone().multiplyScalar(R(0.8, 1.1))); };

// ---------- the quad, copied from the drone photos ----------
const curve = (pts) => new THREE.CatmullRomCurve3(pts.map(([x, z]) => new V3(x, 0, z)), false, 'centripetal');
const WALKS = []; // [curve, width]
for (const s of [-1, 1]) {
  WALKS.push([curve([[s * 1.5, 9], [s * 8, 15], [s * 17, 23], [s * 23, 36], [s * 25, 52], [s * 23, 66], [s * 15, 77], [0, 85]]), 3.2], [curve([[0, 85], [s * 11, 92], [s * 22, 101], [s * 30, 107]]), 3.2], [curve([[s * 24, 60], [s * 31, 63], [s * 41, 66]]), 4.2], [curve([[s * 23, 36], [s * 34, 28], [s * 45, 22]]), 2.4]);
}
WALKS.push([curve([[-22, 68], [-8, 69.5], [8, 69.5], [22, 68]]), 2.8], [curve([[-25, 52], [-10, 52.6], [10, 52.6], [25, 52]]), 1.5], [curve([[-23, 9.8], [0, 10.4], [23, 9.8]]), 4], [curve([[-26, 104], [0, 105.5], [26, 104]]), 2.6]);
const WALK_PTS = WALKS.flatMap(([c, w]) => c.getPoints(60).map((p) => [p.x, p.z, w / 2]));
const BED = [0, 40, 7.2]; // the tiger's flower bed, where the flagpole circle is
const offPath = (x, z, gap = 0.3) => Math.hypot(x - BED[0], z - BED[1]) > BED[2] + gap && Math.hypot(x, z - 85) > 6.2 && !WALK_PTS.some(([a, b, w]) => (x - a) ** 2 + (z - b) ** 2 < (w + gap) ** 2);
const paved = (x, z) => [[40.5, 58.5, -1.12, 44, 17], [-38.5, 58, 1.12, 40, 13]].some(([cx, cz, t, w, d]) => { const a = x - cx, b = z - cz, c = Math.cos(t), k = Math.sin(t); return Math.abs(a * c - b * k) < w / 2 && Math.abs(a * k + b * c) < d / 2; });
function ribbon(scene, mat, c, w, y, rough = 0) {
  const n = 80, P = c.getSpacedPoints(n), L = c.getLength(), pos = [], uv = [], ix = [];
  P.forEach((p, i) => { const t = c.getTangentAt(i / n), nx = -t.z, nz = t.x, a = w / 2 + rough * R(0.2, 1), b = w / 2 + rough * R(0.2, 1); pos.push(p.x + nx * a, y, p.z + nz * a, p.x - nx * b, y, p.z - nz * b); uv.push(0, (i / n) * L / 4, w / 4, (i / n) * L / 4); if (i < n) { const k = i * 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); const nr = g.attributes.normal; for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0);
  const m = add(scene, g, mat); m.material.side = THREE.DoubleSide; m.castShadow = false;
}
const plane = (scene, mat, w, d, x, y, z, ry = 0, du = 8) => { const g = new THREE.PlaneGeometry(w, d), uv = g.attributes.uv; if (du) for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * w / du, uv.getY(i) * d / du); g.rotateX(-PI / 2); const m = add(scene, g, mat, at(x, y, z, ry)); m.castShadow = false; return m; };

// buildings the wind piles snow against: centre, turn, then left, right, back and front in their own metres
const WALLS = [[0, 0, 0, -38, 38, -14, 0], [0, 0, 0, 25, 38, -14, 15], [0, 0, 0, -38, -25, -14, 15], [50, 54, -1.12, -30, 30, -46, 4.8], [-47, 54, 1.12, -27, 27, -34, 0.8], [63, 6, -0.25, -16, 16, -7.5, 7.5]];
const toWall = (x, z) => Math.min(...WALLS.map(([cx, cz, t, l, r, b, f]) => { const a = x - cx, c = z - cz, X = a * Math.cos(t) - c * Math.sin(t), Z = a * Math.sin(t) + c * Math.cos(t); return Math.hypot(Math.max(l - X, 0, X - r), Math.max(b - Z, 0, Z - f)); }));
const step01 = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// the lawn under snow: soft swells, a shovelled bank beside each path, drifts at the walls. It dips under the paths so they show
function snowAt(x, z) {
  let w = Math.hypot(x, z - 85) - 6; for (const [a, b, r] of WALK_PTS) { const d = (x - a) ** 2 + (z - b) ** 2, k = w + r; if (k > 0 && d < k * k) w = Math.sqrt(d) - r; }
  if (paved(x, z)) w = -1;
  const n = bump(x / 40, z / 40), m = bump(x / 11 + 0.3, z / 11), d = toWall(x, z), open = step01(-0.3, 1.1, w + (m - 0.5) * 0.5);
  const pile = 0.75 * Math.exp(-d / 1.1) * (0.4 + m);
  const y = 0.06 + n * 0.24 + m * 0.1 + 0.15 * Math.exp(-(((w - 1) / 0.7) ** 2)) * (0.5 + m);
  return (-0.14 + (y + 0.14) * open + pile * (paved(x, z) ? 0.3 : Math.max(open, 0.75))) * step01(0, 4, Math.min(52 - Math.abs(x), 106 - z, z - 0.5)) - 0.02;
}
function quad(scene, phone) {
  const snow = new THREE.MeshStandardMaterial({ roughness: 0.9 }); snow.userData.kind = 'GROUND'; plane(scene, snow, 900, 900, 0, -0.03, 0, 0, 0);
  const s = phone ? 1.1 : 0.62, g = new THREE.PlaneGeometry(104, 105.5, Math.round(104 / s), Math.round(105.5 / s)); g.rotateX(-PI / 2); g.translate(0, 0, 53.25);
  const gp = g.attributes.position; for (let i = 0; i < gp.count; i++) gp.setY(i, snowAt(gp.getX(i), gp.getZ(i))); g.computeVertexNormals(); add(scene, g, snow).castShadow = false;
  WALKS.forEach(([c, w], i) => ribbon(scene, M.path, c, w + 1.2, 0.03 + i * 0.002));
  const x = new THREE.CircleGeometry(6.4, 40); x.rotateX(-PI / 2); add(scene, x, M.path, at(0, 0.07, 85)).castShadow = false;
  // dry grass poking through
  const straw = ['#b59c66', '#9c8557', '#c4ad7a'].map((c) => new THREE.Color(c));
  for (let i = 0; i < (phone ? 260 : 900); i++) { const a = R(-34, 34), b = R(14, 106); if (bump(a / 23, b / 23) > 0.56 && offPath(a, b, 0.8) && !paved(a, b)) put(G.tuft, M.grass, mat4(a, snowAt(a, b) - 0.05, b, R(0.8, 1.5), R(1, 2.3), R(0.8, 1.5), 0, rnd() * 6), straw[i % 3]); }
  // the round bed: stone edge, a mound of snow, evergreen sprigs and red winter berries
  const [bx, bz, br] = BED, ring = new THREE.TorusGeometry(br, 0.34, 10, 90); ring.rotateX(PI / 2); add(scene, ring, M.crown, at(bx, 0.2, bz));
  const mound = new THREE.SphereGeometry(br - 0.1, 48, 8, 0, PI * 2, 0, PI / 2); mound.scale(1, 0.1, 1); add(scene, mound, M.snow, at(bx, 0.1, bz)).castShadow = false;
  const berry = ['#b3202a', '#c62c30', '#8f1822'].map((c) => new THREE.Color(c));
  for (let i = 0; i < 230; i++) { const a = rnd() * 7, r = Math.sqrt(R(0.62, 0.95)) * br, h = R(0.45, 0.8), px = bx + Math.cos(a) * r, pz = bz + Math.sin(a) * r; put(G.tuft, M.grass, mat4(px, 0.2, pz, 3.2, 3.6, 3.2, 0, a * 3), GREENS[i % 5]); for (let j = 0; j < 4; j++) put(G.berry, M.grass, mat4(px + R(-0.22, 0.22), 0.2 + h * R(0.7, 1.2), pz + R(-0.22, 0.22), 0.085), berry[i % 3]); }
  // benches where people sit
  for (const s of [-1, 1]) { bench(at(s * 4.2, 0, 54.6, PI)); bench(at(s * 12, 0, 54.8, PI)); bench(at(s * 27.8, 0, 46, -s * PI / 2)); bench(at(s * 26.6, 0, 34, -s * 1.2)); bench(at(s * 9.8, 0, 72.4, PI)); bench(at(s * 15.5, 0, 88, s * 2.5)); bench(at(s * 11, 0, 41, -s * PI / 2)); bench(at(s * 14, 0, 7.4, 0)); }
  for (const [a, b] of [[-27.4, 50], [27.4, 50], [-19, 90], [16, 80]]) { put(G.cyl, M.black, mat4(a, 0.5, b, 0.62, 1, 0.62)); put(G.cyl, M.gold, mat4(a, 1.02, b, 0.68, 0.08, 0.68)); cap(null, a, 1.05, b, 0.64, 0.24, 0.64); }
  for (const [a, b] of [[-20, 24], [20, 24], [-28, 42], [28, 42], [-27, 64], [27, 64], [-12, 82], [12, 82], [-19, 95], [19, 95], [-7, 15], [7, 15]]) { put(G.cyl, M.black, mat4(a, 2.3, b, 0.14, 4.6, 0.14)); put(G.cyl, M.black, mat4(a, 0.25, b, 0.36, 0.5, 0.36)); put(G.ball, M.lamp, mat4(a, 4.85, b, 0.34)); put(G.cyl, M.black, mat4(a, 5.18, b, 0.5, 0.1, 0.5)); cap(null, a, 5.2, b, 0.52, 0.2, 0.52); }
  put(G.cyl, M.blue, mat4(30, 1.5, 56, 0.4, 3, 0.4)); put(G.ball, M.lamp, mat4(30, 3.15, 56, 0.24)); // the blue help phone
  // beds and hedges along the front of the main building
  for (const s of [-1, 1]) { block(scene, M.iron, null, s * 16, 0.4, 7.4, 13, 0.8, 0.6); cap(null, s * 16, 0.78, 7.4, 13, 0.26, 0.6); for (let i = 0; i < 9; i++) bush(s * (10.4 + i * 1.7), 3.2, R(0.9, 1.4)); for (let i = 0; i < 6; i++) bush(s * (26.5 + i * 2), 17, 1.1); }
  // students' things: bikes, picnic tables and a pop-up goal
  for (let i = 0; i < 7; i++) { const B = at(28 + i * 0.85, 0, 74 + i * 0.35, 1.2); i !== 4 && bike(B, M.chairs[i % 5]); box(M.metal, B, 0, 0.4, 0.3, 0.7, 0.05, 0.05); }
  for (const [a, b, r] of [[-31, 73, 0.4], [-35, 70, 0.9], [-33, 77, 0.1]]) table(at(a, 0.1, b, r));
  const GP = at(-14, 0, 60, 0.5); goal(GP, 3.6, 1.8); net(scene, GP, 3.6, 1.8);
  // trees, where the photos have them, bare for the winter
  for (const [a, b, k] of [[-32, 36, 1.15], [32, 35, 1.1], [-34, 88, 1.25], [34, 90, 1.2], [-17, 100, 0.95], [18, 100, 1], [-31, 53, 0.8], [35, 49, 0.9], [-16, 17, 0.75], [17, 17.5, 0.8], [-44, 14, 1.3], [44, 12, 1.3], [-10, 118, 1], [10, 119, 1], [-46, 96, 1.4], [48, 98, 1.4], [-60, 104, 1.5], [64, 106, 1.5], [-56, 6, 1.2], [70, 22, 1.5]]) bareTree(at(a, 0, b, rnd() * 6), k * 1.2, phone ? 5 : 6);
  for (const [a, b, k] of [[-40, 30, 1.05], [40, 28, 1.1], [52, 6, 1.3]]) fir(scene, at(a, 0, b), k);
  for (const [a, b] of [[-29, 24], [29, 24], [-36, 60], [35, 80]]) bush(a, b, 1.5);
}
// Killam's paved square and the avenue
function hard(scene) {
  const p = tex(512, 512, (g, w) => { const c = ['#c9c1b2', '#b7aa98', '#a59787', '#d8d1c4', '#9f9689', '#c0a992']; for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { g.fillStyle = c[(rnd() * 6) | 0]; g.fillRect(i * 32, j * 32, 31, 31); } for (let i = 0; i < 6000; i++) { g.fillStyle = 'rgba(60,45,30,.12)'; g.fillRect(rnd() * w, rnd() * w, 2, 2); } g.fillStyle = 'rgba(70,58,44,.5)'; for (let i = 0; i <= 16; i++) { g.fillRect(i * 32 - 1, 0, 1.5, w); g.fillRect(0, i * 32 - 1, w, 1.5); } });
  const m = new THREE.MeshStandardMaterial({ map: p, roughness: 0.95 }); m.userData.kind = 'WALK';
  plane(scene, m, 44, 17, 40.5, 0.03, 58.5, -1.12, 14); plane(scene, m, 40, 13, -38.5, 0.03, 58, 1.12, 14);
  for (let i = 0; i < 3; i++) table(at(36 + i * 1.6, 0, 50 + i * 4.2, 0.5 - i * 0.3));
  plane(scene, M.asphalt, 240, 11, 0, 0.02, 114.5); plane(scene, M.path, 240, 2.4, 0, 0.03, 107.6, 0, 4);
  for (let i = -28; i < 28; i++) box(M.yellow, null, i * 4, 0.04, 114.5, 2.2, 0.02, 0.14); for (let i = 0; i < 9; i++) box(M.pale, null, -4 + i, 0.045, 114.5, 0.5, 0.02, 9.5);
}
// Wickwire Field: turf, football and soccer lines, uprights, floodlights
function field(scene, mark) {
  const W = 66, L = 108, X = -104, Z = -22;
  const t = tex(1024, 1676, (g, w, h) => {
    const m = w / W; for (let i = 0; i < 22; i++) { g.fillStyle = i % 2 ? '#2f7a3d' : '#2a6f38'; g.fillRect(0, i * h / 22, w, h / 22 + 1); }
    for (let i = 0; i < 30000; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,30,0,.12)' : 'rgba(190,240,170,.08)'; g.fillRect(rnd() * w, rnd() * h, 2, 3); }
    const line = (c, k, f) => { g.strokeStyle = c; g.lineWidth = k * m; g.beginPath(); f(); g.stroke(); };
    g.save(); g.translate(w / 2, h / 2);
    line('#e4502e', 0.2, () => { for (let y = -45; y <= 45; y += 10) { g.moveTo(-26 * m, y * m); g.lineTo(26 * m, y * m); } g.rect(-26 * m, -50 * m, 52 * m, 100 * m); });
    line('#ffffff', 0.32, () => { g.rect(-30 * m, -51 * m, 60 * m, 102 * m); g.moveTo(-30 * m, 0); g.lineTo(30 * m, 0); for (const s of [-1, 1]) { g.rect(-20 * m, s > 0 ? 34.5 * m : -51 * m, 40 * m, 16.5 * m); g.rect(-9 * m, s > 0 ? 45.5 * m : -51 * m, 18 * m, 5.5 * m); } g.moveTo(9.15 * m, 0); g.arc(0, 0, 9.15 * m, 0, 7); });
    g.scale(m * 0.13, m * 0.13); g.translate(-60, -60); mark(g); g.restore();
  });
  const turf = new THREE.MeshStandardMaterial({ map: t, roughness: 1 }); turf.userData.snow = 0.78; plane(scene, turf, W, L, X, 0.02, Z, 0, 0);
  for (const s of [-1, 1]) {
    const P = at(X, 0, Z + s * 51, s > 0 ? PI : 0); goal(P, 7.3, 2.44); net(scene, P, 7.3, 2.44);
    const y = at(X, 0, Z + s * 53.2); put(G.cyl, M.yellow, y.clone().multiply(mat4(0, 1.5, 0, 0.3, 3, 0.3))); box(M.yellow, y, 0, 3.05, 0, 5.7, 0.2, 0.2); for (const q of [-1, 1]) put(G.cyl, M.yellow, y.clone().multiply(mat4(q * 2.8, 6.5, 0, 0.18, 7, 0.18)));
    for (const z of [-34, 0, 34]) { const x = X + s * (W / 2 + 2); put(G.cyl, M.metal, mat4(x, 9, Z + z, 0.34, 18, 0.34)); for (let i = 0; i < 6; i++) { box(M.black, null, x, 17.5 + ((i / 3) | 0) * 0.9, Z + z - 1.1 + (i % 3) * 1.1, 0.5, 0.7, 0.9); box(M.lamp, null, x - s * 0.28, 17.5 + ((i / 3) | 0) * 0.9, Z + z - 1.1 + (i % 3) * 1.1, 0.06, 0.6, 0.8); } }
    for (let i = 0; i <= 36; i++) put(G.cyl, M.metal, mat4(X + s * (W / 2 + 1), 1.2, Z - L / 2 + i * 3, 0.07, 2.4, 0.07)); box(M.metal, null, X + s * (W / 2 + 1), 2.35, Z, 0.06, 0.06, L); box(M.metal, null, X + s * (W / 2 + 1), 1.2, Z, 0.04, 0.04, L);
  }
  // stone steps to sit on, a lane, and the row of parked cars
  for (let i = 0; i < 4; i++) box(M.crown, null, X + W / 2 + 3 + i * 0.95, 0.25 + i * 0.36, Z + 6, 0.95, 0.5 + i * 0.72, 62);
  plane(scene, M.asphalt, 12, 118, -56, 0.02, Z + 4); const paint = ['#d9dadb', '#2c2f36', '#9c2f2c', '#35588a', '#8d9297', '#e7e4da'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.3 }));
  for (let i = 0; i < 21; i++) { box(M.pale, null, -59.4, 0.035, Z - 33 + i * 2.8, 4.8, 0.02, 0.12); if (i % 7 !== 3) car(at(-59.6, 0, Z - 31.6 + i * 2.8, PI / 2), paint[(i * 5) % 6]); }
}
// west of campus: other halls, houses in the trees, the Northwest Arm and the far shore
function beyond(scene, phone) {
  const win = (c, g1, cols, rows) => tex(256, 256, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { g.fillStyle = g1[(i * 3 + j * 7 + ((rnd() * 3) | 0)) % g1.length]; g.fillRect((i + 0.2) * w / cols, (j + 0.22) * h / rows, 0.6 * w / cols, 0.52 * h / rows); } });
  const glass = ['#40525f', '#5a7080', '#35434e', '#8fa3ad'], walls = [['#8d5a48', 6, 6], ['#b3a796', 6, 5], ['#d9d5cc', 6, 6], ['#8f8679', 7, 4]].map(([c, a, b]) => new THREE.MeshStandardMaterial({ map: win(c, glass, a, b), roughness: 0.85 }));
  const slab = (m, x, z, w, h, d, ry = 0) => { block(scene, walls[m], at(x, 0, z, ry), 0, h / 2, 0, w, h, d, 17); box(M.snow, at(x, 0, z, ry), 0, h + 0.7, 0, w, 0.3, d); box(M.grey, at(x, 0, z, ry), 0, h + 0.3, 0, w + 0.6, 0.6, d + 0.6); box(M.crown, at(x, 0, z, ry), w * 0.15, h + 1.8, 0, w * 0.3, 2.6, d * 0.4); };
  slab(3, 30, -62, 58, 25, 26); slab(3, 58, -58, 26, 19, 34); slab(3, -24, -66, 34, 15, 26); slab(0, 118, -118, 21, 54, 21, 0.3); slab(2, 92, -40, 40, 17, 18, -0.2); slab(1, 142, -30, 30, 26, 22, 0.4); slab(1, -172, -96, 26, 33, 20, 0.2); slab(2, -150, 54, 44, 18, 16, 0.5); slab(0, 170, 24, 30, 22, 22);
  // the stone hall between the main building and the Killam
  const H = at(63, 0, 6, -0.25); block(scene, M.iron, H, 0, 5, 0, 32, 10, 15); hip(scene, M.grey, H, -16.6, 16.6, -8.1, 8.1, 10, 5, 1); for (let i = 0; i < 8; i++) for (const y of [1.4, 5.6]) sash(H.clone().multiply(at(0, 0, 7.5)), -13 + i * 3.7, y, 1.5, 2.6);
  // houses
  const paint = ['#c95f4a', '#e8dfc8', '#4f7f9c', '#d9a441', '#7d9a6b', '#e6e2da', '#8a5a78', '#5f8f94'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 })), roofs = [M.grey, M.lead, M.slate];
  const prism = new THREE.CylinderGeometry(0.72, 0.72, 1, 3, 1); prism.rotateX(PI / 2); prism.rotateZ(PI); prism.scale(0.82, 0.62, 1);
  for (let i = 0; i < 120; i++) { const side = i % 2 ? 1 : -1, x = side * R(20, 250), z = R(-190, -95); const w = R(7, 11), h = R(5, 8), P = at(x, 0, z, R(-0.4, 0.4)); box(paint[i % 8], P, 0, h / 2, 0, w, h, w * 1.2); put(prism, roofs[i % 3], P.clone().multiply(mat4(0, h + w * 0.2, 0, w * 1.1, w, w * 1.3))); for (const q of [-1, 1]) for (const y of [0.3, 0.68]) box(M.dark, P, q * w * 0.24, h * y, w * 0.605, w * 0.17, h * 0.17, 0.05); }
  // a soft sea of trees, about half of them evergreens
  const wood = (x, y, z, r, l) => { const k = (rnd() * 6) | 0, fir = k === 3 || k === 4 || rnd() < 0.25; put(fir ? G.spruce : G.crown, fir ? M.far : M.bare, fir ? mat4(x, y * 1.1, z, r * 1.15, r * 1.35, r * 1.15, 0, rnd() * 6) : mat4(x, y + r * 0.3, z, r * 2, r * 2.1, r * 2, 0, rnd() * 6), WOODS[fir ? 3 + (k % 2) : k % 3].clone().multiplyScalar(l)); };
  const n = phone ? 1300 : 2600; for (let i = 0; i < n; i++) { const a = R(-330, 330), b = i % 4 ? R(-205, -78) : R(-205, 120); if (Math.abs(a) < 82 && b > -80) continue; if (a < -64 && a > -146 && b > -84 && b < 40) continue; if (b > 0 && Math.abs(a) < 105) continue; const r = R(3.4, 6.4); wood(a, r * 0.75, b, r, R(0.8, 1.15)); }
  for (let i = 0; i < n * 0.55; i++) { const s = i % 2 ? 1 : -1, a = s * R(148, 440), b = R(-160, 190), r = R(4, 7.5); wood(a, r * 0.75, b, r, R(0.8, 1.15)); }
  // the Arm in winter: grey open water with snowy pans of ice near the shore
  const sea = new THREE.MeshStandardMaterial({ color: '#33505f', roughness: 0.12, metalness: 0.1 }); sea.userData.kind = 'WATER';
  plane(scene, sea, 1100, 130, 0, 0.6, -272, 0, 60).receiveShadow = false;
  // the far shore: low snowy hills covered in trees
  { const g = new THREE.PlaneGeometry(1300, 110, 60, 4), p = g.attributes.position; g.rotateX(-PI / 2); for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = (55 - p.getZ(i)) / 110; p.setY(i, k * (17 + 6 * Math.sin(x * 0.012) + 4 * Math.sin(x * 0.031 + 2)) - 1); } g.computeVertexNormals(); add(scene, g, M.snow, at(0, 0, -395)).castShadow = false; }
  for (let i = 0; i < (phone ? 1500 : 3400); i++) { const a = R(-560, 560), k = rnd(), r = R(3.5, 6.5), y = k * (15 + 6 * Math.sin(a * 0.012) + 4 * Math.sin(a * 0.031 + 2)); wood(a, y, -345 - k * 80, r, R(0.8, 1.15)); }
}
function flag(scene, x, z, draw) {
  put(G.cyl, M.pale, mat4(x, 7, z, 0.16, 14, 0.16)); put(G.ball, M.gold, mat4(x, 14.1, z, 0.2)); cap(null, x, 0.58, z, 1.15, 0.2, 1.15); put(G.cyl, M.crown, mat4(x, 0.3, z, 1.2, 0.6, 1.2));
  const g = new THREE.PlaneGeometry(4, 2.1, 14, 4); g.translate(2.1, 0, 0); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex(512, 256, draw), side: THREE.DoubleSide, roughness: 0.8 })); m.material.map.repeat.set(1, 1); m.position.set(x, 12.7, z); m.rotation.y = 0.35; m.castShadow = true; scene.add(m); return m;
}

export const VIEWS = {
  // position, look-at point; `tall` is used when the screen is taller than it is wide
  campus: { p: [0, 29, 122], t: [0, 7.5, 12], f: 42, tall: { p: [0, 31, 139], t: [0, 7, 2], f: 47 } },
  main: { p: [54, 42, 96], t: [-34, 4, -10], f: 48, tall: { p: [38, 44, 104], t: [-34, 3, -10], f: 54 } },
  killam: { p: [8, 5.4, 78], t: [48, 9.5, 46], f: 48, tall: { p: [0, 6, 84], t: [47, 10, 46], f: 56 } },
  dsu: { p: [-7, 5, 80], t: [-45, 7.6, 47], f: 46, tall: { p: [3, 5.6, 86], t: [-44, 8.4, 48], f: 56 } },
};

const SUN = new V3(-88, 44, 34).normalize();

// falling snow. The graphics card moves every flake and wraps it round the camera, so nothing is counted here
function flakes(n) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { p.set([rnd(), rnd(), rnd()], i * 3); const near = i % 5 < 2; a.set([R(1.1, 2.3), near ? R(0.018, 0.05) : R(0.06, 0.16), rnd() * 6.3, near ? 26 : 110], i * 4); }   // fall speed, size, sway, how wide its box is
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, dir: { value: new V3() }, px: { value: 1 } },
    vertexShader: `attribute vec4 a;uniform float t,px;uniform vec3 dir;varying float o;
      void main(){vec3 b=vec3(a.w,a.w*.62,a.w),p=position*b,c=cameraPosition+dir*a.w*.45;
        p.y-=t*a.x;p.x+=t*.8+sin(t*.8+a.z)*.45+sin(t*2.1+a.z*3.)*.12;p.z+=t*.25+cos(t*.65+a.z*1.7)*.4;
        p=mod(p-c+b*.5,b)-b*.5+c;
        vec4 v=viewMatrix*vec4(p,1.);float d=max(.1,-v.z),s=a.y*px/d;
        vec3 e=abs(p-c)/b;                                            // fades out before it wraps
        o=min(1.,s*s/2.6)*smoothstep(.8,3.,d)*smoothstep(.5,.4,max(e.x,max(e.y,e.z)))*clamp(1.25-s*.035,.3,1.)*.92;
        gl_PointSize=clamp(s,1.6,34.);gl_Position=projectionMatrix*v;}`,
    fragmentShader: `varying float o;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(.95,.97,1.,o*smoothstep(.5,.1,r));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const s = new THREE.Points(g, m); s.frustumCulled = false; s.renderOrder = 5; s.layers.set(1); return s;
}

export function createCampus(canvas, { phone = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;   // keeps the tiger gold and the snow white
  // some old phones can't draw into a picture brighter than white: no glow, no mirror and no sky in the glass there, but the scene still shows
  const bright = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  noise(); SNOW.uNoise.value = SNOW.uMirror.value = noiseMap; materials(); shapes(); leaves();
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#dbe3ea', 95, 640);
  // a thin winter overcast, brighter where the low sun sits behind it
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 }, sun: { value: SUN } },
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;uniform float t;uniform vec3 sun;
      float h(vec2 v){v=fract(v*vec2(.1031,.1030));v+=dot(v,v.yx+33.33);return fract((v.x+v.y)*v.x*v.y*7.13);}
      float n(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 v){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(v);v=v*2.03+vec2(17.3,9.1);a*=.5;}return s;}
      void main(){vec3 d=normalize(p);float y=max(d.y,0.);
        vec3 c=mix(vec3(.72,.775,.83),vec3(.42,.54,.68),smoothstep(0.,.55,y));
        vec2 u=d.xz/(y+.16)*.8+vec2(t*.008,0.);float a=fbm(u*1.3+4.),b=fbm(u*2.9+a*1.6+20.);
        c=mix(c,mix(vec3(.57,.645,.735),vec3(.82,.855,.89),smoothstep(.25,.75,a*.65+b*.4)),.8*smoothstep(.01,.16,y));
        float s=max(0.,dot(d,sun));c+=vec3(1.,.86,.66)*(.22*pow(s,6.)+.5*pow(s,60.)+2.2*pow(s,900.));
        if(d.y<0.)c=mix(c,vec3(.60,.65,.72),smoothstep(0.,-.12,d.y));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  // the sky shows in windows, ice and metal. Everything else gets its light from the cheaper lamp below
  let shine = null;
  if (bright) { const pm = new THREE.PMREMGenerator(renderer), around = new THREE.Scene(); around.add(sky); shine = pm.fromScene(around, 0, 1, 1000).texture; pm.dispose(); }
  scene.add(sky); sky.renderOrder = 2;   // after everything in front of it, so hidden sky costs nothing

  hicks(scene);
  killam(scene, at(50, 0, 54, -1.12));      // Killam on the right, SUB on the left, as you face the main building
  sub(scene, at(-47, 0, 54, 1.12));
  quad(scene, phone); hard(scene);
  const tiger = (g) => { const p = (c, d) => { g.fillStyle = c; g.fill(new Path2D(d)); }, o = (c, x, y, a, b) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
    for (const x of [26, 94]) { o('#ffc233', x, 23, 14, 14); o('#241a05', x, 22, 6.5, 6.5); } p('#ffc233', 'M60 109C41 95 11 75 11 46 11 28 24 17 39 17 49 17 56 22 60 31 64 22 71 17 81 17 96 17 109 28 109 46 109 75 79 95 60 109Z');
    p('#241a05', 'M56.5 35h7L60 50zM44.500 27l6 4 .5 11c-4-3-6.500-8-6.500-15zM75.500 27l-6 4-.5 11c4-3 6.500-8 6.500-15zM11.300 42c6 0 11 2 15 6-5 2-10 2-14.500 1zM108.700 42c-6 0-11 2-15 6 5 2 10 2 14.500 1zM14 60c6-1 12 0 17 4-5 3-10 3.500-14.500 2.500zM106 60c-6-1-12 0-17 4 5 3 10 3.500 14.500 2.500z'); o('#fff3d6', 60, 81, 21, 15); o('#241a05', 41, 55, 6, 7.5); o('#241a05', 79, 55, 6, 7.5); p('#241a05', 'M60 77c-5-3-8-5.500-8-8.500a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 3-3 5.500-8 8.500z'); };
  field(scene, tiger); beyond(scene, phone);

  // the big tiger, our own logo, on a stone stand in the round bed
  const ped = new THREE.CylinderGeometry(2.7, 3.3, 1.7, 48); add(scene, ped, M.sand, at(0, 0.9, BED[1])); const lip = new THREE.CylinderGeometry(3, 3, 0.25, 48); add(scene, lip, M.sandDark, at(0, 1.8, BED[1]));
  const logo = heart(scene), SIZE = 2.35; logo.position.set(0, 6.9, BED[1]); logo.scale.setScalar(SIZE);
  const flags = [
    flag(scene, -11, 46, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#d52b1e'; g.fillRect(0, 0, w / 4, h); g.fillRect(w * 0.75, 0, w / 4, h); g.save(); g.translate(w / 2, h / 2); g.scale(1.02, 1.02); const L = [[0, -92], [18, -58], [40, -68], [32, -22], [58, -46], [64, -30], [92, -34], [82, -8], [94, 2], [46, 40], [52, 56], [5, 48], [6, 92]]; g.beginPath(); L.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); [...L].reverse().forEach(([a, b]) => g.lineTo(-a, b)); g.closePath(); g.fill(); g.restore(); }),
    flag(scene, 11, 46, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1246a0'; g.lineWidth = 46; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke(); g.fillStyle = '#ffcd2e'; g.beginPath(); g.moveTo(w / 2 - 42, h / 2 - 50); g.lineTo(w / 2 + 42, h / 2 - 50); g.lineTo(w / 2 + 38, h / 2 + 12); g.quadraticCurveTo(w / 2 + 26, h / 2 + 44, w / 2, h / 2 + 58); g.quadraticCurveTo(w / 2 - 26, h / 2 + 44, w / 2 - 38, h / 2 + 12); g.closePath(); g.fill(); g.fillStyle = '#c8202c'; g.fillRect(w / 2 - 16, h / 2 - 28, 32, 46); }),
  ];
  flush(scene);
  const done = new Set(); scene.traverse((o) => { const m = o.material; if (m?.userData.kind) o.renderOrder = 1;
    if (m?.userData.kind || [M.far, M.bare, M.leaf, M.grass, M.net].includes(m) || o.geometry === G.cap) o.layers.set(1);   // not drawn in the mirror: what shows it, and small or far things
    if (m?.isMeshStandardMaterial && !done.has(m)) { done.add(m); snowy(m); if (m.roughness < 0.45 || m.userData.kind === 'WALK' || m.userData.kind === 'WATER') m.envMap = shine; } });

  // a low sun from the left, softened by cloud, and a little light from behind the camera
  const key = new THREE.DirectionalLight('#ffe6c4', 2.35); key.target.position.set(0, 0, 38); key.position.copy(SUN).multiplyScalar(170).add(key.target.position); key.castShadow = true;
  key.shadow.mapSize.set(phone ? 2048 : 4096, phone ? 2048 : 4096); Object.assign(key.shadow.camera, { left: -92, right: 92, top: 62, bottom: -58, near: 10, far: 330 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.12; key.shadow.radius = 3; scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight('#dce7f4', '#c3cad3', 2.25));
  const fill = new THREE.DirectionalLight('#e8effa', 0.75); fill.position.set(40, 45, 110); scene.add(fill);

  // a few gulls
  const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.35, 0, 0, 0.4, 1.5, 0, 0.1], 3)); wing.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), gulls = Array.from({ length: 9 }, (_, i) => { const g = new THREE.Group(), a = new THREE.Mesh(wing, white), b = new THREE.Mesh(wing, white); b.scale.x = -1; g.add(a, b); g.userData = { a, b, r: 20 + i * 5, y: 30 + (i * 7) % 16, s: 0.1 + (i % 4) * 0.025, o: i * 1.7 }; scene.add(g); return g; });

  const snow = flakes(phone ? 5000 : 15000); scene.add(snow);
  const cam = new THREE.PerspectiveCamera(40, 1, 0.5, 1200), V = THREE.Vector3; cam.layers.enable(1);

  let fx = null, bloom = null;
  if (bright) try {
    fx = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: phone || devicePixelRatio > 1.4 ? 2 : 4 }));
    bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.55, 1);
    fx.addPass(new RenderPass(scene, cam)); fx.addPass(bloom); fx.addPass(new OutputPass());
  } catch (e) { console.warn('Campus bloom off', e); fx = bloom = null; }

  // one mirror, level with the paths, for ice, wet stone and the Arm. Small, and redrawn every fourth frame, or every second while the camera flies
  const LEVEL = 0.05, mcam = new THREE.PerspectiveCamera(), clip = new THREE.Plane(), cut = new THREE.Vector4(), q4 = new THREE.Vector4();
  let mirror = fx && !phone ? new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType }) : null, tick = 0;
  if (mirror) { SNOW.uMirror.value = mirror.texture; SNOW.uMirrorOn.value = 1; }
  const up = new THREE.Vector3(0, -1, 0), look = new THREE.Vector3();
  const reflect = () => {
    mcam.position.set(cam.position.x, 2 * LEVEL - cam.position.y, cam.position.z); mcam.up.copy(up); mcam.lookAt(look.set(now.t.x, 2 * LEVEL - now.t.y, now.t.z)); mcam.updateMatrixWorld();
    const P = mcam.projectionMatrix.copy(cam.projectionMatrix), e = P.elements;
    SNOW.uMirrorAt.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(P).multiply(mcam.matrixWorldInverse);
    // cut away everything below the mirror (Lengyel's oblique near plane, as in three's Reflector)
    clip.normal.set(0, 1, 0); clip.constant = -LEVEL; clip.applyMatrix4(mcam.matrixWorldInverse); cut.set(clip.normal.x, clip.normal.y, clip.normal.z, clip.constant);
    q4.set((Math.sign(cut.x) + e[8]) / e[0], (Math.sign(cut.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cut.multiplyScalar(2 / cut.dot(q4));
    e[2] = cut.x; e[6] = cut.y; e[10] = cut.z + 1; e[14] = cut.w; mcam.projectionMatrixInverse.copy(P).invert();
    SNOW.uMirrorOn.value = 0; renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, mcam); renderer.setRenderTarget(null); SNOW.uMirrorOn.value = 1;
  };

  const now = { p: new V(), t: new V(), f: 40 }, from = { p: new V(), t: new V(), f: 40 }, e = { p: new V(), t: new V(), f: 40 }, d = new V(), Y = new V(0, 1, 0);
  let to = 'campus', k = 1, yaw = 0, yawTo = 0, tall = false, shift = 0;
  const spec = (n) => { const v = VIEWS[n], s = tall ? v.tall : v; e.p.fromArray(s.p); e.t.fromArray(s.t); e.f = s.f; };
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
  renderer.shadowMap.needsUpdate = true;
  const place = (t, dt) => {
    spec(to);
    if (k < 1) {
      k = Math.min(1, k + dt / 2.1); const q = ease(k);
      now.p.lerpVectors(from.p, e.p, q); now.p.y += Math.sin(q * PI) * 7; now.t.lerpVectors(from.t, e.t, q); now.f = from.f + (e.f - from.f) * q;
    } else { now.p.copy(e.p); now.t.copy(e.t); now.f = e.f; }
    yaw += (yawTo - yaw) * Math.min(1, dt * 6);
    d.copy(now.p).sub(now.t).applyAxisAngle(Y, yaw + Math.sin(t * 0.16) * 0.035);
    cam.position.copy(now.t).add(d); cam.position.y = Math.max(1.6, cam.position.y); cam.fov = now.f; if (shift) cam.setViewOffset(shift[2], shift[3], shift[0], shift[1], shift[2], shift[3]); cam.updateProjectionMatrix(); cam.lookAt(now.t); cam.updateMatrixWorld();
  };
  return {
    renderer, scene, cam,
    // builds the shaders in the background, so the page doesn't freeze on the first frame
    warm() { place(0, 0); renderer.setRenderTarget(fx ? fx.readBuffer : null); const p = renderer.compileAsync(scene, cam); renderer.setRenderTarget(null); return p; },
    // for slow machines: first without the mirror, then without bloom. Says whether there was anything left to switch off
    lighter() {
      if (mirror) { SNOW.uMirrorOn.value = 0; SNOW.uMirror.value = noiseMap; mirror.dispose(); mirror = null; return true; }
      if (bloom?.enabled) { bloom.enabled = false; return true; }
      return false;
    },
    resize(w, h, dpr) {
      tall = h > w * 1.05; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); cam.aspect = w / h; k = 1;
      if (fx) { fx.setPixelRatio(dpr); fx.setSize(w, h); const b = phone ? 0.35 : 0.5; bloom.setSize(w * b, h * b); }   // bloom is soft, so it can be small
      mirror?.setSize(Math.round(w * 0.4), Math.round(h * 0.4));
    },
    go(name, instant) { if (name === to && k >= 1) return; from.p.copy(now.p); from.t.copy(now.t); from.f = now.f; to = name; k = instant ? 1 : 0; yawTo = 0; },
    turn(d) { yawTo = Math.max(-0.42, Math.min(0.42, yawTo + d)); },
    // moves the picture sideways or down so text has room; fractions of the screen
    offset(x, y, w, h) { shift = [x * w, y * h, w, h]; },
    frame(t, dt) {
      place(t, dt);
      sky.material.uniforms.t.value = t;
      const u = snow.material.uniforms; u.t.value = t; cam.getWorldDirection(u.dir.value); u.px.value = renderer.domElement.height / (2 * Math.tan(now.f * PI / 360));
      logo.rotation.y = Math.sin(t * 0.7) * 0.5; const b = 1 + Math.max(0, Math.sin(t * 2.6)) ** 8 * 0.035; logo.scale.setScalar(SIZE * b);
      for (const f of flags) { const a = f.geometry.attributes.position, n = f.geometry.attributes.normal; for (let i = 0; i < a.count; i++) { const x = a.getX(i), w = x * 2.1 - t * 5, s = 0.09 * (Math.sin(w) + 2.1 * x * Math.cos(w)), l = Math.hypot(s, 1); a.setZ(i, Math.sin(w) * 0.09 * x); n.setXYZ(i, -s / l, 0, 1 / l); } a.needsUpdate = n.needsUpdate = true; }
      for (const g of gulls) { const u = g.userData, k = t * u.s + u.o; g.position.set(Math.cos(k) * u.r, u.y + Math.sin(t * 0.5 + u.o) * 1.5, 5 + Math.sin(k) * u.r * 0.7); g.rotation.y = -k; const w = Math.sin(t * 6 + u.o) * 0.5 * (0.4 + 0.6 * Math.max(0, Math.sin(t * 0.4 + u.o))); u.a.rotation.z = w + 0.12; u.b.rotation.z = -w - 0.12; }
      if (mirror && (!dt || tick % (k < 1 ? 2 : 4) === 0)) { reflect(); if (!tick) renderer.shadowMap.needsUpdate = true; }   // the mirror skips small things, so the shadows are drawn again for the real view
      tick++;
      if (fx) fx.render(dt); else renderer.render(scene, cam);
    },
  };
}
