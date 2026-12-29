import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { NewCampaign } from '@/components/new-campaign';
import { ScenePage } from '@/components/scene-page';
import { getUser } from '@/server/auth';
import { keyHint } from '@/server/keys';

export const metadata: Metadata = { title: 'New campaign' };

export default async function NewPage() {
  const user = await getUser();
  if (!user) redirect('/');
  return (
    <ScenePage scene="road" user={user}>
      <h1 className="pt-6 pb-6 text-4xl sm:text-5xl">Start a campaign</h1>
      <NewCampaign keyHint={await keyHint(user.id)} />
    </ScenePage>
  );
}
