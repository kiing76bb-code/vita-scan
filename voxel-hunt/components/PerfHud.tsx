'use client';

import { useEffect, useRef, useState } from 'react';
import { perf } from '@/lib/perf';

/**
 * Live FPS / draw-call readout. Runs its own rAF loop and writes textContent
 * directly — measuring performance must not itself cost a React render per frame.
 *
 * Leave this on when checking the build on a real phone: `meshes` is the proof
 * that nothing is being drawn one cube at a time.
 */
export function PerfHud() {
  const [open, setOpen] = useState(false);
  const bodyRef = useRef<HTMLPreElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let raf = 0;
    const tick = () => {
      const el = bodyRef.current;
      if (el) {
        el.textContent =
          `fps        ${perf.fps.toFixed(0).padStart(3)}\n` +
          `draw calls ${String(perf.calls).padStart(3)}\n` +
          `triangles  ${perf.triangles.toLocaleString()}\n` +
          `meshes     ${perf.meshes}  (per-cube: none)\n` +
          `instanced  ${perf.instancedMeshes}\n` +
          `agents     ${perf.agents}\n` +
          `sim        ${perf.simMs.toFixed(2)} ms  (peak ${perf.simMsPeak.toFixed(2)})\n` +
          `cubes left ${perf.cubesLeft}\n` +
          `dpr        ${perf.dpr.toFixed(2)}`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open]);

  return (
    <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="pointer-events-auto rounded-md border border-white/15 bg-black/40 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-white/60 backdrop-blur"
      >
        {open ? 'hide stats' : 'stats'}
      </button>
      {open && (
        <pre
          ref={bodyRef}
          className="pointer-events-none rounded-md border border-white/10 bg-black/55 px-2 py-1.5 font-mono text-[10px] leading-relaxed text-white/80 backdrop-blur"
        />
      )}
    </div>
  );
}
