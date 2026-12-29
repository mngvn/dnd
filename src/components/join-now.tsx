'use client';

import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { ErrorNote, useAction } from './ui';

export function JoinNow({ code }: { code: string }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  return (
    <div className="max-w-md space-y-3">
      <button
        className="btn btn-primary"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            const { id } = await api<{ id: string }>('campaigns/join', 'POST', { code });
            router.push(`/campaign/${id}`);
          })
        }
      >
        Join the campaign
      </button>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
