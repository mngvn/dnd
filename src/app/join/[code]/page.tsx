import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { EnterForm } from '@/components/enter-form';
import { JoinNow } from '@/components/join-now';
import { ScenePage } from '@/components/scene-page';
import { getUser } from '@/server/auth';

export const metadata: Metadata = { title: 'You are invited' };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const code = decodeURIComponent((await params).code);
  if (!/^[a-z0-9]{1,12}$/i.test(code)) redirect('/');
  const user = await getUser();
  return (
    <ScenePage scene="tavern" user={user}>
      <div className="flex min-h-[70dvh] flex-col justify-center">
        <h1 className="text-5xl">There is a seat for you</h1>
        <p className="mt-4 mb-8 max-w-[46ch] font-story text-xl leading-relaxed">
          A friend has invited you to their campaign. You will create a hero next.
        </p>
        {user ? <JoinNow code={code} /> : <EnterForm action="Take your seat" />}
      </div>
    </ScenePage>
  );
}
