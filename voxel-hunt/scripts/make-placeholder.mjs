// Generates levels/level-01.json as a PLACEHOLDER.
//
// This is a plain algorithmic solid (an octahedron sliced into horizontal color
// bands), not a designed model. It exists so the engine can be built and profiled
// before real art arrives. Replace it by running:
//
//   npm run level:from-image -- ../reference/<your-art>.png
//
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'levels', 'level-01.json');

const R = 10;
const BANDS = ['#4cc9f0', '#4361ee', '#7209b7', '#f72585', '#ffb703'];

const inside = (x, y, z) => Math.abs(x) + Math.abs(y) + Math.abs(z) <= R;

// Shell only — real voxel art is hollow, and a solid core would hide agents
// inside the model where you cannot see them work.
const voxels = [];
for (let x = -R; x <= R; x++) {
  for (let y = -R; y <= R; y++) {
    for (let z = -R; z <= R; z++) {
      if (!inside(x, y, z)) continue;
      const buried =
        inside(x + 1, y, z) &&
        inside(x - 1, y, z) &&
        inside(x, y + 1, z) &&
        inside(x, y - 1, z) &&
        inside(x, y, z + 1) &&
        inside(x, y, z - 1);
      if (buried) continue;
      const band = Math.min(BANDS.length - 1, Math.floor(((y + R) / (2 * R + 1)) * BANDS.length));
      voxels.push({ x, y, z, color: BANDS[band] });
    }
  }
}

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(voxels));
console.log(`Wrote ${voxels.length} placeholder voxels in ${BANDS.length} colors to ${out}`);
