import type { ColorGroup, Level, LevelFile, Voxel } from './types';

/** World size of one grid step. Cube geometry is slightly smaller so edges read. */
export const CELL = 1;
export const CUBE_SIZE = 0.94;

function normalizeColor(raw: string): string {
  const c = raw.trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(c)) {
    return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`;
  }
  return c;
}

/**
 * Turn a raw level file into instance-ready buffers.
 *
 * The model is centered on X/Z and vertically centered on Y so OrbitControls can
 * orbit the origin. Voxels are bucketed by color; each bucket becomes exactly one
 * InstancedMesh at render time.
 */
export function buildLevel(file: LevelFile): Level {
  if (!Array.isArray(file) || file.length === 0) {
    throw new Error('Level file must be a non-empty array of {x,y,z,color}.');
  }

  const voxels: Voxel[] = file.map((v, i) => {
    if (
      !Number.isFinite(v?.x) ||
      !Number.isFinite(v?.y) ||
      !Number.isFinite(v?.z) ||
      typeof v?.color !== 'string'
    ) {
      throw new Error(`Voxel ${i} is malformed; expected {x,y,z,color}.`);
    }
    return { x: v.x, y: v.y, z: v.z, color: normalizeColor(v.color) };
  });

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const v of voxels) {
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
    if (v.z < minZ) minZ = v.z;
    if (v.z > maxZ) maxZ = v.z;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;

  const total = voxels.length;
  const px = new Float32Array(total);
  const py = new Float32Array(total);
  const pz = new Float32Array(total);
  const groupOf = new Uint16Array(total);
  const slotOf = new Uint32Array(total);

  // Preserve first-seen color order so the bucket row is stable across reloads.
  const order: string[] = [];
  const byColor = new Map<string, number[]>();
  for (let i = 0; i < total; i++) {
    const v = voxels[i];
    px[i] = (v.x - cx) * CELL;
    py[i] = (v.y - cy) * CELL;
    pz[i] = (v.z - cz) * CELL;
    let bucket = byColor.get(v.color);
    if (!bucket) {
      bucket = [];
      byColor.set(v.color, bucket);
      order.push(v.color);
    }
    bucket.push(i);
  }

  if (order.length > 65535) {
    throw new Error('More than 65535 distinct colors; groupOf is a Uint16Array.');
  }

  const groups: ColorGroup[] = order.map((color, gi) => {
    const members = byColor.get(color)!;
    for (let slot = 0; slot < members.length; slot++) {
      const globalIndex = members[slot];
      groupOf[globalIndex] = gi;
      slotOf[globalIndex] = slot;
    }
    return { color, members: Uint32Array.from(members), count: members.length };
  });

  // Measured, not derived from the bounding box: the model orbits about Y, so the
  // furthest any voxel sits from that axis is exactly how wide it can ever appear.
  const halfCube = CELL * 0.5;
  let radiusXZ = 0;
  let halfY = 0;
  for (let i = 0; i < total; i++) {
    const rxz = Math.hypot(px[i], pz[i]);
    if (rxz > radiusXZ) radiusXZ = rxz;
    const ay = Math.abs(py[i]);
    if (ay > halfY) halfY = ay;
  }
  radiusXZ += halfCube;
  halfY += halfCube;

  const size = Math.max(radiusXZ, halfY);
  const radius = Math.hypot(radiusXZ, halfY);

  return { groups, px, py, pz, groupOf, slotOf, total, radiusXZ, halfY, size, radius };
}
