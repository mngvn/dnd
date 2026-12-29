import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Profile, SignIn, SignOut } from '@/components/account';
import { ScenePage } from '@/components/scene-page';
import { getUser } from '@/server/auth';
import { env } from '@/server/env';
import { keyHint } from '@/server/keys';

export const metadata: Metadata = { title: 'Your account' };

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getUser();
  const cloud = env().mode === 'cloud';
  if (!user && !cloud) redirect('/');
  const linkFailed = (await searchParams).error === 'link';
  return (
    <ScenePage scene="castle" user={user}>
      <h1 className="pt-6 pb-6 text-4xl sm:text-5xl">{user ? 'Your account' : 'Welcome back'}</h1>
      <div className="panel max-w-2xl space-y-9 p-5 sm:p-7">
        {user && <Profile name={user.name} hint={await keyHint(user.id)} />}
        {cloud && (!user || user.guest) && <SignIn guest={Boolean(user)} linkFailed={linkFailed} />}
        {user && <SignOut guest={user.guest} />}
      </div>
    </ScenePage>
  );
}
