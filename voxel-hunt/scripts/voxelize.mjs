#!/usr/bin/env node
//
// Converts reference art into a Voxel Hunt level file: [{x,y,z,color}, ...]
//
//   npm run level:from-image -- ../reference/creature.png
//   npm run level:from-image -- art.png --depth 4 --colors 6 --out levels/level-01.json
//   npm run level:from-image -- model.vox
//
// PNG input  : each opaque pixel becomes a column of voxels `--depth` deep.
//              Transparent (and, with --bg, background-colored) pixels are skipped.
//              Colors are snapped to the `--colors` most common values, because
//              one InstancedMesh is created per distinct color — anti-aliased art
//              with 400 near-identical shades would mean 400 draw calls.
// .vox input : MagicaVoxel, using the file's own palette (already quantized).
//
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { PNG } from 'pngjs';

const argv = process.argv.slice(2);
if (argv.length === 0 || argv[0].startsWith('--')) {
  console.error('Usage: node scripts/voxelize.mjs <file.png|file.vox> [--depth N] [--colors N] [--out path] [--hollow] [--bg]');
  process.exit(1);
}

const input = resolve(argv[0]);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? fallback : argv[i + 1];
};
const flag = (name) => argv.includes(`--${name}`);

const depth = Number(opt('depth', 3));
const maxColors = Number(opt('colors', 8));
const outPath = resolve(opt('out', 'levels/level-01.json'));
const dropBackground = flag('bg');
const hollow = flag('hollow');

const hex = (r, g, b) =>
  `#${[r, g, b].map((v) => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('')}`;

function voxelsFromPng(file) {
  const png = PNG.sync.read(readFileSync(file));
  const { width, height, data } = png;

  // Tally exact colors, weighted by pixel count.
  const tally = new Map();
  const px = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = data[i + 3];
      if (a < 128) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const key = (r << 16) | (g << 8) | b;
      tally.set(key, (tally.get(key) ?? 0) + 1);
      px.push({ x, y, r, g, b });
    }
  }
  if (px.length === 0) throw new Error('No opaque pixels found in the image.');

  let palette = [...tally.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, Math.max(1, maxColors))
    .map(([key]) => [(key >> 16) & 255, (key >> 8) & 255, key & 255]);

  // --bg treats the single most common color as backdrop and drops it.
  let background = null;
  if (dropBackground) {
    background = palette.shift() ?? null;
  }
  if (palette.length === 0) throw new Error('Every color was dropped; try without --bg.');

  const nearest = (r, g, b) => {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < palette.length; i++) {
      const [pr, pg, pb] = palette[i];
      const d = (pr - r) ** 2 + (pg - g) ** 2 + (pb - b) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { index: best, dist: bestD };
  };

  const bgDist = (r, g, b) =>
    background ? (background[0] - r) ** 2 + (background[1] - g) ** 2 + (background[2] - b) ** 2 : Infinity;

  const voxels = [];
  const layers = Math.max(1, depth);
  for (const p of px) {
    const { index, dist } = nearest(p.r, p.g, p.b);
    if (bgDist(p.r, p.g, p.b) < dist) continue; // closer to the backdrop than to any kept color
    const color = hex(...palette[index]);
    // Image Y grows downward; flip it so the model stands up in the scene.
    const gy = height - 1 - p.y;
    for (let z = 0; z < layers; z++) {
      if (hollow && layers > 2 && z > 0 && z < layers - 1) continue;
      voxels.push({ x: p.x, y: gy, z, color });
    }
  }
  return voxels;
}

// MagicaVoxel's built-in palette, used only when a file carries no RGBA chunk
// (every modern export does carry one).
const DEFAULT_VOX_PALETTE = (() => {
  const p = [[0, 0, 0]];
  for (let i = 1; i < 256; i++) {
    p.push([((i >> 5) & 7) * 36, ((i >> 2) & 7) * 36, (i & 3) * 85]);
  }
  return p;
})();

function voxelsFromVox(file) {
  const buf = readFileSync(file);
  if (buf.toString('ascii', 0, 4) !== 'VOX ') throw new Error('Not a MagicaVoxel .vox file.');

  let palette = DEFAULT_VOX_PALETTE;
  const models = [];

  // Walk the chunk tree; we only care about SIZE/XYZI/RGBA.
  let off = 8;
  while (off < buf.length - 12) {
    const id = buf.toString('ascii', off, off + 4);
    const contentBytes = buf.readUInt32LE(off + 4);
    const childBytes = buf.readUInt32LE(off + 8);
    const body = off + 12;

    if (id === 'XYZI') {
      const n = buf.readUInt32LE(body);
      const list = [];
      for (let i = 0; i < n; i++) {
        const p = body + 4 + i * 4;
        list.push([buf[p], buf[p + 1], buf[p + 2], buf[p + 3]]);
      }
      models.push(list);
    } else if (id === 'RGBA') {
      const p = [];
      for (let i = 0; i < 256; i++) {
        const q = body + i * 4;
        p.push([buf[q], buf[q + 1], buf[q + 2]]);
      }
      // .vox palettes are stored off by one: index i in XYZI maps to entry i-1.
      palette = [[0, 0, 0], ...p.slice(0, 255)];
    }

    off = id === 'MAIN' ? body : body + contentBytes + childBytes;
  }

  if (models.length === 0) throw new Error('No XYZI chunk found in the .vox file.');

  // MagicaVoxel is Z-up; the scene is Y-up.
  return models[0].map(([x, y, z, ci]) => ({
    x,
    y: z,
    z: y,
    color: hex(...(palette[ci] ?? [255, 255, 255])),
  }));
}

const ext = extname(input).toLowerCase();
let voxels;
if (ext === '.png') voxels = voxelsFromPng(input);
else if (ext === '.vox') voxels = voxelsFromVox(input);
else throw new Error(`Unsupported input "${ext}". Use a .png or .vox file.`);

writeFileSync(outPath, JSON.stringify(voxels));

const byColor = new Map();
for (const v of voxels) byColor.set(v.color, (byColor.get(v.color) ?? 0) + 1);
console.log(`Wrote ${voxels.length} voxels to ${outPath}`);
console.log(`${byColor.size} colors => ${byColor.size} InstancedMesh draw calls:`);
for (const [color, n] of [...byColor.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${color}  ${n}`);
}
if (byColor.size > 12) {
  console.warn('\nWarning: more than 12 colors means a crowded bucket row. Re-run with --colors 6.');
}
