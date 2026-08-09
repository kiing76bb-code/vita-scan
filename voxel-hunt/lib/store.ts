import { create } from 'zustand';

export type GameStatus = 'playing' | 'won';

type GameState = {
  status: GameStatus;
  /** Cubes left per color group, mirroring Level.groups order. */
  remaining: number[];
  aliveTotal: number;
  totalCubes: number;
  /** Group has a swarm in the air right now. */
  busy: boolean[];
  /** Bumped on reset so the scene can rebuild its mutable state. */
  epoch: number;
  /** The level's starting counts, kept so a restart can restore them synchronously. */
  groupCounts: number[];

  reset: (groupCounts: number[]) => void;
  /** Called from the render loop; no-ops unless something actually changed. */
  sync: (remaining: number[], aliveTotal: number, busy: boolean[]) => void;
  nextLevel: () => void;
};

function sameNumbers(a: number[], b: number[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function sameBools(a: boolean[], b: boolean[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export const useGame = create<GameState>((set, get) => ({
  status: 'playing',
  remaining: [],
  aliveTotal: 0,
  totalCubes: 0,
  busy: [],
  epoch: 0,
  groupCounts: [],

  reset: (groupCounts) => {
    const total = groupCounts.reduce((a, b) => a + b, 0);
    set({
      status: 'playing',
      groupCounts: groupCounts.slice(),
      remaining: groupCounts.slice(),
      aliveTotal: total,
      totalCubes: total,
      busy: groupCounts.map(() => false),
    });
  },

  sync: (remaining, aliveTotal, busy) => {
    const s = get();
    const countsChanged = !sameNumbers(s.remaining, remaining);
    const busyChanged = !sameBools(s.busy, busy);
    if (!countsChanged && !busyChanged) return;
    set({
      remaining: countsChanged ? remaining : s.remaining,
      busy: busyChanged ? busy : s.busy,
      aliveTotal,
      status: aliveTotal === 0 ? 'won' : s.status,
    });
  },

  // Restores the counts in the same commit as the epoch bump. Leaving it to the
  // scene's effect would render one frame with every bucket still showing zero.
  nextLevel: () =>
    set((s) => ({
      epoch: s.epoch + 1,
      status: 'playing',
      remaining: s.groupCounts.slice(),
      aliveTotal: s.totalCubes,
      busy: s.groupCounts.map(() => false),
    })),
}));
