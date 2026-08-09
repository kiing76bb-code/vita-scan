'use client';

import dynamic from 'next/dynamic';

// WebGL has no server-side equivalent; skip SSR entirely rather than hydrate a canvas.
const VoxelHunt = dynamic(() => import('@/components/VoxelHunt'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[100dvh] items-center justify-center bg-ink text-sm text-white/40">
      Loading level…
    </div>
  ),
});

export default function Page() {
  return <VoxelHunt />;
}
