/**
 * Mutable perf sample shared between the render loop and the DOM HUD.
 *
 * Intentionally a plain object rather than store state: the HUD reads it from its
 * own rAF loop and writes textContent directly, so showing live stats costs zero
 * React renders.
 */
export const perf = {
  fps: 0,
  /** WebGL draw calls for the last frame. The headline number for this project. */
  calls: 0,
  triangles: 0,
  /** Non-instanced Mesh objects in the scene. Must stay tiny — never one per cube. */
  meshes: 0,
  instancedMeshes: 0,
  agents: 0,
  /** Rolling average ms spent in swarm + cube simulation per frame. Hardware-independent. */
  simMs: 0,
  simMsPeak: 0,
  cubesLeft: 0,
  dpr: 1,
  /** Camera distance from the model centre; useful when tuning level framing. */
  camDist: 0,
};

// Exposed so scripts/perf-check.mjs — and Safari's remote inspector, when you are
// checking a real phone — can read the same numbers the HUD shows.
if (typeof window !== 'undefined') {
  (window as unknown as { __voxelHuntPerf: typeof perf }).__voxelHuntPerf = perf;
}
