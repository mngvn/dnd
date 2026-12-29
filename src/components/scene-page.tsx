import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import type { SceneId } from '@/game/content/scenes';
import { PALETTES, SceneArt } from './scene-art';

export const sceneAccent = (scene: SceneId): CSSProperties =>
  ({ '--color-accent': PALETTES[scene].accent }) as CSSProperties;

/** A page set in front of a scene, used for everything outside a running game. */
export function ScenePage({
  scene,
  user,
  children,
}: {
  scene: SceneId;
  user?: { name: string; guest: boolean } | null;
  children: ReactNode;
}) {
  return (
    <div style={sceneAccent(scene)} className="relative isolate min-h-dvh">
      <div className="fixed inset-0 -z-10">
        <SceneArt scene={scene} className="size-full" />
        <div className="absolute inset-0 bg-linear-to-t from-ink via-ink/70 to-ink/10 lg:bg-linear-to-r lg:from-ink/95 lg:via-ink/50 lg:to-transparent" />
      </div>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <Link href="/" className="font-title text-2xl">
          Lanternfall
        </Link>
        {user && (
          <Link href="/account" className="btn btn-quiet btn-small text-bone">
            {user.name}
            {user.guest && <span className="text-dim">(guest)</span>}
          </Link>
        )}
      </header>
      <main className="mx-auto max-w-6xl px-5 pb-16">{children}</main>
    </div>
  );
}
