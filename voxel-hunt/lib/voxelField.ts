import * as THREE from 'three';
import type { Level } from './types';

/** Seconds a cube takes to shrink away once a swarm agent reaches it. */
export const EAT_DURATION = 0.2;

const dummy = new THREE.Object3D();
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Owns the mutable per-cube state for a level and writes it straight into
 * InstancedMesh buffers.
 *
 * Deliberately not React state: at 60fps a store update per cube would re-render
 * the tree hundreds of times a second. React only ever sees the throttled
 * summary counts pushed by `drainCounts`.
 */
export class VoxelField {
  readonly level: Level;
  /** 1 while the cube is on screen, 0 once fully eaten. */
  readonly alive: Uint8Array;
  /** 1 once a swarm agent has committed to this cube, so no two agents share it. */
  readonly claimed: Uint8Array;
  /** Remaining (not yet fully eaten) cubes per color group. */
  readonly remaining: Uint32Array;

  private readonly meshes: (THREE.InstancedMesh | null)[];
  /** Global indices currently mid-shrink, plus a parallel progress array. */
  private readonly dyingIndices: number[] = [];
  private readonly dyingT: number[] = [];
  private readonly touched: Set<number> = new Set();

  private countsDirty = true;
  aliveTotal: number;

  constructor(level: Level) {
    this.level = level;
    this.alive = new Uint8Array(level.total).fill(1);
    this.claimed = new Uint8Array(level.total);
    this.remaining = Uint32Array.from(level.groups.map((g) => g.count));
    this.meshes = level.groups.map(() => null);
    this.aliveTotal = level.total;
  }

  /** Called once per group when its InstancedMesh mounts; seeds every matrix. */
  attach(groupIndex: number, mesh: THREE.InstancedMesh | null) {
    this.meshes[groupIndex] = mesh;
    if (!mesh) return;

    const { members } = this.level.groups[groupIndex];
    const { px, py, pz } = this.level;
    for (let slot = 0; slot < members.length; slot++) {
      const gi = members[slot];
      if (this.alive[gi]) {
        dummy.position.set(px[gi], py[gi], pz[gi]);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        mesh.setMatrixAt(slot, dummy.matrix);
      } else {
        mesh.setMatrixAt(slot, HIDDEN);
      }
      // instanceColor multiplies the material color; white = untouched.
      mesh.setColorAt(slot, WHITE);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }

  /** True if the cube can still be targeted by a swarm agent. */
  isTargetable(globalIndex: number): boolean {
    return this.alive[globalIndex] === 1 && this.claimed[globalIndex] === 0;
  }

  claim(globalIndex: number) {
    this.claimed[globalIndex] = 1;
  }

  release(globalIndex: number) {
    this.claimed[globalIndex] = 0;
  }

  /** Start the shrink animation. Safe to call twice; the second call is a no-op. */
  beginEat(globalIndex: number) {
    if (this.alive[globalIndex] !== 1) return;
    if (this.dyingIndices.indexOf(globalIndex) !== -1) return;
    this.dyingIndices.push(globalIndex);
    this.dyingT.push(0);
  }

  /**
   * Advances shrink animations. Only cubes that are actually dying get their
   * matrices rewritten — a static 5000-cube model costs zero buffer writes here.
   */
  update(dt: number) {
    if (this.dyingIndices.length === 0) return;

    const { px, py, pz, groupOf, slotOf } = this.level;
    this.touched.clear();

    for (let i = this.dyingIndices.length - 1; i >= 0; i--) {
      const gi = this.dyingIndices[i];
      const t = Math.min(1, this.dyingT[i] + dt / EAT_DURATION);
      this.dyingT[i] = t;

      const g = groupOf[gi];
      const slot = slotOf[gi];
      const mesh = this.meshes[g];
      this.touched.add(g);

      if (t >= 1) {
        this.alive[gi] = 0;
        this.claimed[gi] = 0;
        this.remaining[g] -= 1;
        this.aliveTotal -= 1;
        this.countsDirty = true;
        if (mesh) mesh.setMatrixAt(slot, HIDDEN);
        // swap-remove
        const last = this.dyingIndices.length - 1;
        this.dyingIndices[i] = this.dyingIndices[last];
        this.dyingT[i] = this.dyingT[last];
        this.dyingIndices.pop();
        this.dyingT.pop();
        continue;
      }

      if (!mesh) continue;
      // Shrink with a slight pop, and overbrighten so it reads as a flash-and-fade.
      // instanceColor above 1 brightens the Lambert result; this keeps the whole
      // model in the opaque pass, which real alpha blending would have cost us.
      const pop = t < 0.25 ? 1 + t * 0.6 : 1.15 * (1 - (t - 0.25) / 0.75);
      const scale = Math.max(0, pop) * (1 - t * t);
      dummy.position.set(px[gi], py[gi], pz[gi]);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(slot, dummy.matrix);

      const flash = 1 + 2.2 * (1 - t) * (1 - t);
      FLASH.setScalar(flash);
      mesh.setColorAt(slot, FLASH);
    }

    for (const g of this.touched) {
      const mesh = this.meshes[g];
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  /** Returns fresh counts at most once per frame, or null when nothing changed. */
  drainCounts(): { remaining: number[]; aliveTotal: number } | null {
    if (!this.countsDirty) return null;
    this.countsDirty = false;
    return { remaining: Array.from(this.remaining), aliveTotal: this.aliveTotal };
  }
}

const WHITE = new THREE.Color(1, 1, 1);
const FLASH = new THREE.Color(1, 1, 1);
