# Voxel Hunt

A color-sort swarm puzzle rendered as a real 3D scene. Tap a color bucket, a swarm
of agents flies out and eats every cube of that color, and the level clears when
nothing is left.

Next.js 14 (App Router) · React Three Fiber · Three.js · Zustand · TypeScript · Tailwind.
No backend — levels are local JSON.

This app lives in a subdirectory of the `vita-scan` repo. The Vite app at the
repository root is a separate project and is untouched.

## Run it

```bash
cd voxel-hunt
npm install
npm run dev
```

To open it on a phone on the same network:

```bash
npm run dev -- -H 0.0.0.0     # then browse to http://<your-lan-ip>:3000
```

## Deploying to Vercel

Import the repo and set **Root Directory** to `voxel-hunt`. Framework preset
Next.js, everything else default.

## How the rendering works

The non-negotiable constraint is that cubes are never individual meshes.

- `buildLevel()` buckets the level's voxels by color and produces flat typed
  arrays of instance positions.
- The scene renders **one `THREE.InstancedMesh` per color**, plus **one more for
  the entire swarm**. A 402-cube, 5-color level is 6 draw calls total, whether
  it holds 400 cubes or 40,000.
- `VoxelField` and `Swarm` are plain classes holding `Uint8Array`/`Float32Array`
  state. They are deliberately outside React: at 60fps, routing per-cube state
  through a store would re-render the tree hundreds of times a second. React only
  receives throttled summary counts, and `Scene` is `memo`'d so the 3D subtree
  does not reconcile when those counts change.
- Only cubes that are mid-animation get their matrices rewritten each frame.
  Static cubes cost zero buffer writes.
- Material is `MeshLambertMaterial`, not `MeshStandardMaterial` — no PBR maths,
  no shadow maps, no post-processing.
- The eat animation is a shrink plus an `instanceColor` flash rather than real
  alpha. That keeps the whole model in the opaque pass; making it transparent
  would force per-instance depth sorting for a 200ms effect.

Tap **stats** in the top-left to see live FPS, draw calls, and — as the standing
proof of the above — `meshes 0`, the count of non-instanced meshes in the scene.

## Levels

Level files are plain arrays, exactly as specified:

```json
[{ "x": 0, "y": 0, "z": 0, "color": "#4cc9f0" }]
```

`levels/level-01.json` is currently a **placeholder**: an algorithmically
generated octahedron shell in five color bands, produced by
`scripts/make-placeholder.mjs`. It is a test fixture, not a designed model —
it exists so the engine could be built and profiled before real art arrived.

To replace it with real art:

```bash
npm run level:from-image -- ../reference/creature.png --depth 3 --colors 6
npm run level:from-image -- model.vox
```

`scripts/voxelize.mjs` accepts pixel-art PNGs (each opaque pixel becomes a column
of voxels `--depth` deep) and MagicaVoxel `.vox` files. It quantizes to the
`--colors` most common colors, because one InstancedMesh is created per distinct
color — anti-aliased art with 400 near-identical shades would mean 400 draw
calls. Pass `--bg` to drop the most common color as a backdrop. It prints the
resulting color/draw-call breakdown so regressions are obvious.

## Performance status — read this before shipping

**The iPhone Safari 60fps requirement has NOT been verified.** This was built in
a Linux container with no GPU and no iOS device. Chromium here falls back to
SwiftShader software rasterisation, so any FPS number measured in this
environment says nothing about a phone.

What *was* measured and does hold, via `npm run perf` (headless Chromium,
390×844 viewport, 4× CPU throttling):

| Metric | Result |
| --- | --- |
| Draw calls, idle | 5 (one per color) |
| Draw calls, 165 agents swarming | 6 |
| Non-instanced meshes in scene | 0 |
| Triangles, peak | ~22k |
| Simulation CPU per frame, 165 agents | 0.92 ms average, 2.7 ms peak — at 4× throttle |
| Level clears end-to-end | yes |
| "Next level" restores the level | yes |

Draw calls, mesh counts, and triangle counts are hardware-independent. The
simulation cost is CPU-bound JS and transfers reasonably: 0.92 ms under 4×
throttling implies roughly a quarter of that unthrottled, which leaves the whole
16.7 ms budget essentially free for rendering.

The remaining risk is entirely GPU-side — fill rate at iPhone pixel densities.
Mitigations already in place: DPR capped at 2 (iPhones report 3, and rendering
2.25× the pixels is the easiest way to lose 60fps), antialiasing off, no shadows,
no post-processing, and a drei `PerformanceMonitor` that drops DPR to 1 if frame
rate declines.

**To verify on a real device:** run `npm run dev -- -H 0.0.0.0`, open the LAN
address in iOS Safari, tap **stats**, and watch `fps` and `dpr` while swarming.
If `fps` sits at 60 with `dpr 2`, it's clear. If `dpr` drops to 1 on its own, the
PerformanceMonitor caught a decline and the fill-rate ceiling was hit — lower the
`dpr` cap in `components/VoxelHunt.tsx`. Safari's Web Inspector can attach to the
phone; `window.__voxelHuntPerf` holds the same numbers.

## Not in this pass

Level editor, sound, leaderboard, backend, multiple levels, monetization.
"Next level" intentionally loops the same level.
