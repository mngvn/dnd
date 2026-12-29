import Link from 'next/link';
import { EnterForm, JoinForm } from '@/components/enter-form';
import { SceneArt } from '@/components/scene-art';
import { ScenePage } from '@/components/scene-page';
import { getUser } from '@/server/auth';
import { listCampaigns } from '@/server/campaigns';
import { env } from '@/server/env';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const user = await getUser();
  if (!user) return <Welcome cloud={env().mode === 'cloud'} />;
  const campaigns = await listCampaigns(user.id);

  return (
    <ScenePage scene="camp" user={user}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 pt-6 pb-8 sm:pt-12">
        <h1 className="text-4xl sm:text-5xl">
          {campaigns.length > 0 ? 'Where were we?' : 'No stories yet'}
        </h1>
        <Link href="/new" className="btn btn-primary">
          Start a campaign
        </Link>
      </div>
      {campaigns.length === 0 && (
        <p className="mb-10 max-w-prose font-story text-xl leading-relaxed">
          Start one and invite your friends, or enter the code from someone who already has. You can
          play alone too: a full handwritten adventure is included.
        </p>
      )}
      <ul className="mb-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {campaigns.map((c) => (
          <li key={c.id}>
            <Link
              href={`/campaign/${c.id}`}
              className="group relative flex aspect-16/10 flex-col justify-end overflow-hidden rounded-lg border border-line p-4 hover:border-white/50"
            >
              <SceneArt scene={c.art ?? 'road'} className="absolute inset-0 size-full" />
              <span className="absolute inset-0 bg-linear-to-t from-ink to-transparent" />
              <span className="relative font-title text-2xl leading-tight">{c.name}</span>
              <span className="relative">
                {c.session === 0
                  ? 'Not started'
                  : `Session ${c.session}${c.scene ? `, ${c.scene}` : ''}`}
              </span>
              <span className="relative text-dim">
                {c.hero ? `You play ${c.hero}` : 'You have no hero yet'}
                {c.players > 1 && ` with ${c.players - 1} other${c.players > 2 ? 's' : ''}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <JoinForm />
    </ScenePage>
  );
}

function Welcome({ cloud }: { cloud: boolean }) {
  return (
    <ScenePage scene="village">
      <div className="flex min-h-[72dvh] flex-col justify-end pb-6 lg:justify-center">
        <h1 className="max-w-[13ch] text-[clamp(2.7rem,7.5vw,5.2rem)] leading-[0.98]">
          The lanterns are lit. The table is set.
        </h1>
        <p className="mt-5 mb-8 max-w-[46ch] font-story text-xl leading-relaxed">
          Gather your friends for a fantasy campaign that remembers everything you do. An AI Dungeon
          Master tells the story, the rules keep it fair, and the dice are always real.
        </p>
        <EnterForm action="Pull up a chair" />
        <p className="mt-4 text-dim">
          No sign-up needed.
          {cloud && (
            <>
              {' '}
              Been here before?{' '}
              <Link className="link text-bone" href="/account">
                Sign in
              </Link>
            </>
          )}
        </p>
      </div>
    </ScenePage>
  );
}
