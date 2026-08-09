'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import levelData from '@/levels/level-01.json';
import { buildLevel } from '@/lib/level';
import { Swarm } from '@/lib/swarm';
import { VoxelField } from '@/lib/voxelField';
import { useGame } from '@/lib/store';
import type { LevelFile } from '@/lib/types';
import { Scene, type SceneApi } from './Scene';
import { PerfHud } from './PerfHud';

export default function VoxelHunt() {
  const epoch = useGame((s) => s.epoch);
  const status = useGame((s) => s.status);
  const remaining = useGame((s) => s.remaining);
  const busy = useGame((s) => s.busy);
  const aliveTotal = useGame((s) => s.aliveTotal);
  const totalCubes = useGame((s) => s.totalCubes);
  const nextLevel = useGame((s) => s.nextLevel);

  // Rebuilt only when the level resets. Holds all mutable simulation state, which
  // deliberately lives outside React.
  const runtime = useMemo(() => {
    const level = buildLevel(levelData as LevelFile);
    return { level, field: new VoxelField(level), swarm: new Swarm() };
  }, [epoch]);

  useEffect(() => {
    useGame.getState().reset(runtime.level.groups.map((g) => g.count));
  }, [runtime]);

  const apiRef = useRef<SceneApi | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);

  const handleBucket = useCallback((groupIndex: number, el: HTMLElement) => {
    const wrap = canvasWrapRef.current;
    const api = apiRef.current;
    if (!wrap || !api) return;
    const bucket = el.getBoundingClientRect();
    const canvas = wrap.getBoundingClientRect();
    const centerX = bucket.left + bucket.width / 2;
    const ndcX = ((centerX - canvas.left) / canvas.width) * 2 - 1;
    api.tap(groupIndex, ndcX);
  }, []);

  const groups = runtime.level.groups;
  const eaten = totalCubes - aliveTotal;
  const progress = totalCubes === 0 ? 0 : eaten / totalCubes;

  return (
    <main className="flex h-[100dvh] w-full flex-col overflow-hidden bg-ink text-white">
      <header className="flex shrink-0 items-center justify-between px-4 pt-4 pb-2">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Voxel Hunt</h1>
          <p className="text-xs text-white/45">Tap a color to send the swarm</p>
        </div>
        <div className="text-right">
          <div className="font-mono text-lg leading-none tabular-nums">{aliveTotal}</div>
          <div className="text-[10px] uppercase tracking-widest text-white/40">left</div>
        </div>
      </header>

      <div className="mx-4 h-1 shrink-0 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-white/70 transition-[width] duration-200 ease-out"
          style={{ width: `${progress * 100}%` }}
        />
      </div>

      <div ref={canvasWrapRef} className="relative min-h-0 flex-1">
        <Canvas
          // DPR is capped at 2: iPhones report 3, and rendering 2.25x the pixels
          // is the single easiest way to lose 60fps on a phone.
          dpr={[1, 2]}
          gl={{
            antialias: false,
            powerPreference: 'high-performance',
            alpha: false,
            stencil: false,
            depth: true,
          }}
          camera={{ fov: 45, near: 0.1, far: 300 }}
        >
          <Scene key={epoch} field={runtime.field} swarm={runtime.swarm} apiRef={apiRef} />
        </Canvas>

        <PerfHud />

        {status === 'won' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-ink/85 backdrop-blur-sm">
            <div className="text-center">
              <div className="text-3xl font-semibold tracking-tight">Level clear</div>
              <div className="mt-1 text-sm text-white/50">
                {totalCubes} voxels eaten · {groups.length} colors
              </div>
            </div>
            <button
              onClick={nextLevel}
              className="rounded-full bg-white px-8 py-3 text-base font-semibold text-ink active:scale-95 transition-transform"
            >
              Next level
            </button>
          </div>
        )}
      </div>

      <nav
        aria-label="Color buckets"
        className="shrink-0 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3"
      >
        <ul className="flex items-end justify-center gap-2">
          {groups.map((group, gi) => {
            const left = remaining[gi] ?? group.count;
            const cleared = left === 0;
            return (
              <li key={group.color}>
                <button
                  type="button"
                  disabled={cleared}
                  onPointerDown={(e) => handleBucket(gi, e.currentTarget)}
                  aria-label={`Send swarm at ${group.color}, ${left} cubes left`}
                  className={[
                    'flex h-16 w-16 select-none flex-col items-center justify-center gap-1 rounded-2xl',
                    'border transition-[transform,opacity] duration-150 touch-manipulation',
                    cleared
                      ? 'border-white/5 opacity-25'
                      : 'border-white/15 active:scale-90 hover:border-white/30',
                    busy[gi] ? 'animate-pulse' : '',
                  ].join(' ')}
                  style={{ backgroundColor: cleared ? 'transparent' : `${group.color}22` }}
                >
                  <span
                    className="h-6 w-6 rounded-lg shadow-inner"
                    style={{ backgroundColor: group.color }}
                  />
                  <span className="font-mono text-[11px] tabular-nums text-white/70">{left}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </main>
  );
}
