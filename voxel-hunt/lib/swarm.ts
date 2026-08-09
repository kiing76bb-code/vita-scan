import * as THREE from 'three';
import type { VoxelField } from './voxelField';

/** Hard ceiling on live agents. One InstancedMesh, one draw call, whatever happens. */
export const MAX_AGENTS = 220;
/** Agents a single bucket tap may field at once; the rest of the color is eaten by recycling. */
const MAX_AGENTS_PER_WAVE = 90;

const STATE_IDLE = 0;
const STATE_SEEK = 1;
const STATE_EAT = 2;
const STATE_LEAVE = 3;

const EAT_DWELL = 0.14;
/** An agent that has been seeking this long eats where it stands (anti-soft-lock). */
const SEEK_TIMEOUT = 6;
const LEAVE_DURATION = 0.22;
const ARRIVE_DISTANCE = 0.42;

type Wave = {
  id: number;
  group: number;
  /** Remaining target voxels for this wave, nearest-first, consumed from the end. */
  queue: number[];
  origin: THREE.Vector3;
  color: THREE.Color;
  agents: number;
};

const dummy = new THREE.Object3D();
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Fixed-pool swarm simulation. Structure-of-arrays so the hot loop touches
 * contiguous typed arrays instead of chasing object pointers — this is the part
 * that has to stay cheap on a phone.
 */
export class Swarm {
  private readonly state = new Uint8Array(MAX_AGENTS);
  private readonly px = new Float32Array(MAX_AGENTS);
  private readonly py = new Float32Array(MAX_AGENTS);
  private readonly pz = new Float32Array(MAX_AGENTS);
  private readonly vx = new Float32Array(MAX_AGENTS);
  private readonly vy = new Float32Array(MAX_AGENTS);
  private readonly vz = new Float32Array(MAX_AGENTS);
  /** Per-agent approach offset, so a wave spreads out instead of forming a line. */
  private readonly ox = new Float32Array(MAX_AGENTS);
  private readonly oy = new Float32Array(MAX_AGENTS);
  private readonly oz = new Float32Array(MAX_AGENTS);
  private readonly speed = new Float32Array(MAX_AGENTS);
  private readonly timer = new Float32Array(MAX_AGENTS);
  private readonly target = new Int32Array(MAX_AGENTS).fill(-1);
  private readonly waveOf = new Int32Array(MAX_AGENTS).fill(-1);

  private readonly waves = new Map<number, Wave>();
  private nextWaveId = 1;
  private mesh: THREE.InstancedMesh | null = null;
  private highWater = 0;
  /** Flight speed, scaled to the model so big and small levels feel the same. */
  private baseSpeed = 10;

  activeCount = 0;

  attach(mesh: THREE.InstancedMesh | null) {
    this.mesh = mesh;
    if (!mesh) return;
    for (let i = 0; i < MAX_AGENTS; i++) {
      mesh.setMatrixAt(i, HIDDEN);
      mesh.setColorAt(i, WHITE);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // Agents roam the whole model; a fixed generous sphere beats reculling each frame.
    mesh.frustumCulled = false;
  }

  /** True while any wave still has agents in the air or targets left to assign. */
  get busy(): boolean {
    return this.waves.size > 0;
  }

  hasWaveForGroup(group: number): boolean {
    for (const w of this.waves.values()) if (w.group === group) return true;
    return false;
  }

  /**
   * Send a wave at every remaining cube of one color.
   * `origin` is where agents fly in from — the tapped bucket, projected into the scene.
   */
  tap(field: VoxelField, group: number, origin: THREE.Vector3, colorHex: string): boolean {
    const members = field.level.groups[group].members;
    const { px, py, pz } = field.level;

    const queue: number[] = [];
    for (let i = 0; i < members.length; i++) {
      const gi = members[i];
      if (field.isTargetable(gi)) queue.push(gi);
    }
    if (queue.length === 0) return false;

    // A 40-unit-wide model at a fixed 10 u/s would mean seconds of dead air
    // before the first bite. Scale the swarm to the level instead.
    this.baseSpeed = Math.max(9, field.level.size * 1.6);

    // Nearest-first: sorted descending, then popped from the end, so the swarm
    // visibly chews outward from the bucket instead of scattering.
    queue.sort((a, b) => {
      const da = (px[a] - origin.x) ** 2 + (py[a] - origin.y) ** 2 + (pz[a] - origin.z) ** 2;
      const db = (px[b] - origin.x) ** 2 + (py[b] - origin.y) ** 2 + (pz[b] - origin.z) ** 2;
      return db - da;
    });

    const wave: Wave = {
      id: this.nextWaveId++,
      group,
      queue,
      origin: origin.clone(),
      color: new THREE.Color(colorHex),
      agents: 0,
    };
    this.waves.set(wave.id, wave);

    const budget = Math.min(MAX_AGENTS_PER_WAVE, queue.length);
    for (let n = 0; n < budget; n++) {
      const slot = this.findFreeAgent();
      if (slot === -1) break;
      if (!this.assign(slot, wave, field)) break;
      this.spawnAt(slot, wave, n / budget);
    }

    if (wave.agents === 0) {
      // Pool was saturated by another color; drop the wave and let the user retap.
      for (const gi of wave.queue) field.release(gi);
      this.waves.delete(wave.id);
      return false;
    }
    return true;
  }

  private findFreeAgent(): number {
    for (let i = 0; i < MAX_AGENTS; i++) {
      if (this.state[i] === STATE_IDLE) return i;
    }
    return -1;
  }

  /** Pulls the next live target off the wave queue. Returns false when it's dry. */
  private assign(slot: number, wave: Wave, field: VoxelField): boolean {
    while (wave.queue.length > 0) {
      const gi = wave.queue.pop()!;
      if (!field.isTargetable(gi)) continue;
      field.claim(gi);
      this.target[slot] = gi;
      if (this.waveOf[slot] !== wave.id) {
        this.waveOf[slot] = wave.id;
        wave.agents++;
      }
      return true;
    }
    return false;
  }

  private spawnAt(slot: number, wave: Wave, phase: number) {
    const spread = 1.6;
    this.px[slot] = wave.origin.x + (Math.random() - 0.5) * spread;
    // Stagger the launch depth so the wave streams out rather than popping in.
    this.py[slot] = wave.origin.y + (Math.random() - 0.5) * spread - phase * 2.5;
    this.pz[slot] = wave.origin.z + (Math.random() - 0.5) * spread;
    this.vx[slot] = 0;
    this.vy[slot] = 0;
    this.vz[slot] = 0;
    this.state[slot] = STATE_SEEK;
    this.timer[slot] = 0;
    this.speed[slot] = this.baseSpeed * (0.85 + Math.random() * 0.45);
    this.randomizeOffset(slot);
    if (slot >= this.highWater) this.highWater = slot + 1;

    if (this.mesh) this.mesh.setColorAt(slot, wave.color);
  }

  private randomizeOffset(slot: number) {
    // Random point in a small sphere; agents converge on slightly different faces.
    const t = Math.random() * Math.PI * 2;
    const u = Math.random() * 2 - 1;
    const r = 0.55 * Math.cbrt(Math.random());
    const s = Math.sqrt(1 - u * u);
    this.ox[slot] = r * s * Math.cos(t);
    this.oy[slot] = r * s * Math.sin(t);
    this.oz[slot] = r * u;
  }

  private retire(slot: number) {
    this.state[slot] = STATE_IDLE;
    this.target[slot] = -1;
    const waveId = this.waveOf[slot];
    this.waveOf[slot] = -1;
    const wave = this.waves.get(waveId);
    if (wave) {
      wave.agents--;
      if (wave.agents <= 0 && wave.queue.length === 0) this.waves.delete(waveId);
    }
    if (this.mesh) this.mesh.setMatrixAt(slot, HIDDEN);
  }

  update(dt: number, field: VoxelField) {
    const mesh = this.mesh;
    const { px: tx, py: ty, pz: tz } = field.level;
    let active = 0;
    const write = mesh !== null;

    for (let i = 0; i < this.highWater; i++) {
      const st = this.state[i];
      if (st === STATE_IDLE) continue;
      active++;

      if (st === STATE_LEAVE) {
        this.timer[i] += dt;
        const k = Math.min(1, this.timer[i] / LEAVE_DURATION);
        this.px[i] += this.vx[i] * dt;
        this.py[i] += this.vy[i] * dt;
        this.pz[i] += this.vz[i] * dt;
        if (k >= 1) {
          this.retire(i);
          continue;
        }
        if (write) this.writeAgent(i, AGENT_RADIUS * (1 - k));
        continue;
      }

      if (st === STATE_EAT) {
        this.timer[i] += dt;
        if (this.timer[i] >= EAT_DWELL) {
          const wave = this.waves.get(this.waveOf[i]);
          if (wave && this.assign(i, wave, field)) {
            this.state[i] = STATE_SEEK;
            this.timer[i] = 0;
            this.randomizeOffset(i);
          } else {
            this.state[i] = STATE_LEAVE;
            this.timer[i] = 0;
            this.vx[i] *= 0.3;
            this.vy[i] = 2.5;
            this.vz[i] *= 0.3;
          }
        }
        if (write) this.writeAgent(i, AGENT_RADIUS * (1 + Math.sin(this.timer[i] * 40) * 0.18));
        continue;
      }

      // STATE_SEEK
      const gi = this.target[i];
      if (gi < 0 || field.alive[gi] === 0) {
        const wave = this.waves.get(this.waveOf[i]);
        if (wave && this.assign(i, wave, field)) {
          this.randomizeOffset(i);
          this.timer[i] = 0;
        } else {
          this.state[i] = STATE_LEAVE;
          this.timer[i] = 0;
          this.vy[i] = 2.5;
        }
        continue;
      }

      // Distance to the cube itself, before any spread offset is applied.
      let cdx = tx[gi] - this.px[i];
      let cdy = ty[gi] - this.py[i];
      let cdz = tz[gi] - this.pz[i];
      const centerDist = Math.hypot(cdx, cdy, cdz);

      // The per-agent offset fans the wave out in flight but decays to zero on
      // approach — otherwise an agent settles on its offset point, which can sit
      // outside ARRIVE_DISTANCE, and it hovers there forever.
      const spread = Math.min(1, centerDist / 3);
      const gx = tx[gi] + this.ox[i] * spread;
      const gy = ty[gi] + this.oy[i] * spread;
      const gz = tz[gi] + this.oz[i] * spread;
      const dx = gx - this.px[i];
      const dy = gy - this.py[i];
      const dz = gz - this.pz[i];
      const dist = Math.hypot(dx, dy, dz) || 1e-5;

      // Steer toward the target; exponential smoothing keeps it framerate-independent.
      const sp = this.speed[i];
      const inv = sp / dist;
      const blend = 1 - Math.exp(-9 * dt);
      this.vx[i] += (dx * inv - this.vx[i]) * blend;
      this.vy[i] += (dy * inv - this.vy[i]) * blend;
      this.vz[i] += (dz * inv - this.vz[i]) * blend;

      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;

      cdx = tx[gi] - this.px[i];
      cdy = ty[gi] - this.py[i];
      cdz = tz[gi] - this.pz[i];

      // Safety net: an agent that somehow cannot converge still commits, so a
      // level can never soft-lock with cubes that nobody will ever eat.
      this.timer[i] += dt;
      const stuck = this.timer[i] > SEEK_TIMEOUT;

      // On a slow frame an agent can travel further than ARRIVE_DISTANCE in one
      // step and skip straight past its cube, then orbit it forever. Widen the
      // arrival test to at least the distance covered this step.
      const arrive = Math.max(ARRIVE_DISTANCE, this.speed[i] * dt * 0.8);
      if (cdx * cdx + cdy * cdy + cdz * cdz < arrive * arrive || stuck) {
        field.beginEat(gi);
        this.state[i] = STATE_EAT;
        this.timer[i] = 0;
      }

      if (write) this.writeAgent(i, AGENT_RADIUS);
    }

    this.activeCount = active;

    if (mesh) {
      mesh.count = this.highWater;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    if (active === 0) {
      this.highWater = 0;
      if (mesh) mesh.count = 0;
    }
  }

  private writeAgent(i: number, scale: number) {
    dummy.position.set(this.px[i], this.py[i], this.pz[i]);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    this.mesh!.setMatrixAt(i, dummy.matrix);
  }

  /** Drops every agent and wave; used when a level is reset. */
  reset(field: VoxelField) {
    for (const wave of this.waves.values()) {
      for (const gi of wave.queue) field.release(gi);
    }
    this.waves.clear();
    this.state.fill(STATE_IDLE);
    this.target.fill(-1);
    this.waveOf.fill(-1);
    this.highWater = 0;
    this.activeCount = 0;
    if (this.mesh) {
      this.mesh.count = 0;
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

const AGENT_RADIUS = 0.3;
const WHITE = new THREE.Color(1, 1, 1);
