'use client';

import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, PerformanceMonitor } from '@react-three/drei';
import { CUBE_SIZE } from '@/lib/level';
import { MAX_AGENTS, Swarm } from '@/lib/swarm';
import { VoxelField } from '@/lib/voxelField';
import { useGame } from '@/lib/store';
import { perf } from '@/lib/perf';

export type SceneApi = {
  /** ndcX is the tapped bucket's horizontal position in clip space (-1..1). */
  tap: (groupIndex: number, ndcX: number) => void;
};

type Props = {
  field: VoxelField;
  swarm: Swarm;
  apiRef: React.MutableRefObject<SceneApi | null>;
};

/**
 * memo() matters here. The parent re-renders every time a cube is eaten, and
 * without this the whole 3D subtree reconciles hundreds of times per level.
 * All three props are stable for the lifetime of a level.
 */
export const Scene = memo(function Scene({ field, swarm, apiRef }: Props) {
  const { level } = field;
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);
  const setDpr = useThree((s) => s.setDpr);

  // One geometry and one material per color, created once and shared.
  const cubeGeometry = useMemo(() => new THREE.BoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE), []);
  const agentGeometry = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);

  useEffect(() => {
    return () => {
      cubeGeometry.dispose();
      agentGeometry.dispose();
    };
  }, [cubeGeometry, agentGeometry]);

  const framedOnce = useRef(false);

  useEffect(() => {
    scene.background = new THREE.Color('#080b14');
  }, [scene]);

  /**
   * Frames the model to fit whichever axis is tighter. On a portrait phone that
   * is the horizontal one, and ignoring it crops the model off both sides.
   * Re-runs on resize but keeps the direction the player has orbited to.
   */
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / Math.max(1, size.height);
    const halfV = THREE.MathUtils.degToRad(cam.fov) / 2;
    const halfH = Math.atan(Math.tan(halfV) * aspect);
    // Fit the horizontal reach across the screen, and the vertical reach down it.
    // The vertical term adds part of radiusXZ because the default view is tilted,
    // which tips some of the model's width into its on-screen height.
    const distH = level.radiusXZ / Math.tan(halfH);
    const distV = (level.halfY * 0.9 + level.radiusXZ * 0.45) / Math.tan(halfV);
    const dist = Math.max(distH, distV) * 1.1;

    if (!framedOnce.current) {
      framedOnce.current = true;
      camera.position.set(0.55, 0.45, 0.7).setLength(dist);
    } else {
      // Keep whatever angle the player orbited to; only correct the distance.
      camera.position.setLength(dist);
    }
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }, [camera, level.radiusXZ, level.halfY, size.width, size.height]);

  useEffect(() => {
    apiRef.current = {
      tap: (groupIndex, ndcX) => {
        if (field.remaining[groupIndex] === 0) return;
        if (swarm.hasWaveForGroup(groupIndex)) return;
        const origin = spawnOrigin(camera, ndcX, level.size);
        swarm.tap(field, groupIndex, origin, level.groups[groupIndex].color);
      },
    };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef, camera, field, swarm, level.groups]);

  // Stable across renders. An inline arrow here would give every render a new ref
  // identity, so React would detach/reattach and attach() would re-seed every
  // instance matrix — wiping in-flight eat animations and agent colors.
  const cubeRefs = useMemo(
    () =>
      level.groups.map(
        (_, gi) => (mesh: THREE.InstancedMesh | null) => field.attach(gi, mesh),
      ),
    [level.groups, field],
  );
  const swarmRef = useCallback(
    (mesh: THREE.InstancedMesh | null) => swarm.attach(mesh),
    [swarm],
  );

  const prevBusy = useRef<boolean[]>(level.groups.map(() => false));
  const meshScanAt = useRef(0);
  const fpsAccum = useRef({ frames: 0, time: 0 });

  useFrame((_, rawDelta) => {
    // Clamp: a backgrounded tab returns a huge delta that would teleport agents
    // straight through their targets.
    const dt = Math.min(rawDelta, 1 / 20);

    // The simulation cost is the part that is ours; GPU cost is the device's.
    // Tracking it separately makes it possible to tell those two apart on a phone.
    const simStart = performance.now();
    swarm.update(dt, field);
    field.update(dt);
    const simMs = performance.now() - simStart;
    perf.simMs += (simMs - perf.simMs) * 0.1;
    if (simMs > perf.simMsPeak) perf.simMsPeak = simMs;

    // --- push summary state to React, only when it actually changed ---
    const counts = field.drainCounts();
    let busyChanged = false;
    const busy = prevBusy.current;
    for (let g = 0; g < level.groups.length; g++) {
      const b = swarm.hasWaveForGroup(g);
      if (busy[g] !== b) {
        busy[g] = b;
        busyChanged = true;
      }
    }
    if (counts || busyChanged) {
      useGame
        .getState()
        .sync(counts ? counts.remaining : useGame.getState().remaining, field.aliveTotal, busy.slice());
    }

    // --- perf sampling ---
    const acc = fpsAccum.current;
    acc.frames++;
    acc.time += rawDelta;
    if (acc.time >= 0.5) {
      perf.fps = acc.frames / acc.time;
      acc.frames = 0;
      acc.time = 0;
    }
    perf.calls = gl.info.render.calls;
    perf.triangles = gl.info.render.triangles;
    perf.agents = swarm.activeCount;
    perf.cubesLeft = field.aliveTotal;
    perf.dpr = gl.getPixelRatio();
    perf.camDist = camera.position.length();

    // Structural check, once a second: prove nothing is rendering per-cube meshes.
    meshScanAt.current += rawDelta;
    if (meshScanAt.current >= 1) {
      meshScanAt.current = 0;
      let plain = 0;
      let instanced = 0;
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        if ((m as THREE.InstancedMesh).isInstancedMesh) instanced++;
        else plain++;
      });
      perf.meshes = plain;
      perf.instancedMeshes = instanced;
    }
  });

  return (
    <>
      <PerformanceMonitor
        onDecline={() => setDpr(1)}
        onIncline={() => setDpr(Math.min(2, window.devicePixelRatio))}
      />

      <hemisphereLight args={['#cfe4ff', '#1b2233', 1.0]} />
      <directionalLight position={[8, 14, 10]} intensity={1.35} />
      <directionalLight position={[-10, 4, -8]} intensity={0.35} color="#8ab4ff" />

      {/* One InstancedMesh per color. This is the whole point of the renderer:
          a 400-cube model is 5 draw calls, not 400 objects. */}
      {level.groups.map((group, gi) => (
        <instancedMesh
          key={group.color}
          ref={cubeRefs[gi]}
          args={[cubeGeometry, undefined, group.count]}
          frustumCulled={false}
        >
          <meshLambertMaterial color={group.color} />
        </instancedMesh>
      ))}

      {/* Every swarm agent of every colour, in a single instanced draw call. */}
      <instancedMesh ref={swarmRef} args={[agentGeometry, undefined, MAX_AGENTS]}>
        <meshLambertMaterial flatShading emissive="#101820" />
      </instancedMesh>

      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.09}
        rotateSpeed={0.75}
        zoomSpeed={0.8}
        // Vertical rotation is clamped short of the horizon, so the camera can never
        // pass under the model and always keeps a slight downward tilt.
        minPolarAngle={Math.PI * 0.12}
        maxPolarAngle={Math.PI * 0.47}
        minDistance={Math.max(3, level.size * 0.9)}
        maxDistance={level.radius * 6}
        target={[0, 0, 0]}
        touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE }}
      />
    </>
  );
});

const tmpDir = new THREE.Vector3();
const tmpCamDir = new THREE.Vector3();

/**
 * Projects a point just off the bottom edge of the screen, at the tapped bucket's
 * horizontal position, onto the plane through the origin facing the camera — so
 * agents fly in from under the bucket the player actually pressed.
 */
function spawnOrigin(camera: THREE.Camera, ndcX: number, modelSize: number): THREE.Vector3 {
  tmpDir.set(ndcX, -1.3, 0.5).unproject(camera).sub(camera.position).normalize();
  camera.getWorldDirection(tmpCamDir);
  const denom = tmpDir.dot(tmpCamDir);
  const distanceToTarget = camera.position.length();
  const t = Math.abs(denom) < 1e-4 ? distanceToTarget : distanceToTarget / denom;
  const origin = camera.position.clone().addScaledVector(tmpDir, t);

  // Zoomed out, that plane intersection lands a long way from the model. Pull it
  // back in so the flight-in time stays constant however the player framed the shot.
  const maxOffset = modelSize * 1.9;
  if (origin.length() > maxOffset) origin.setLength(maxOffset);
  return origin;
}
