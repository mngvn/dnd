import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { Game } from '@/components/game/game';
import { getUser } from '@/server/auth';
import { getSnapshot } from '@/server/campaigns';
import { AppError } from '@/server/errors';
import { keyHint } from '@/server/keys';

export const metadata: Metadata = { title: 'Campaign' };

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await getUser();
  if (!user) redirect('/');
  const snapshot = await getSnapshot(id, user.id).catch((error: unknown) => {
    if (error instanceof AppError && error.status === 404) return null;
    throw error;
  });
  if (!snapshot) notFound();
  return <Game initial={snapshot} keyHint={await keyHint(user.id)} />;
}
