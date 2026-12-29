import { requireUser } from '@/server/auth';
import { deleteCampaign, getSnapshot } from '@/server/campaigns';
import { id, route } from '@/server/http';

export const GET = route<{ id: string }>(async (request, params) => {
  const user = await requireUser();
  const since = Number(request.nextUrl.searchParams.get('since')) || 0;
  return (await getSnapshot(id(params.id), user.id, since)) ?? { unchanged: true };
});

export const DELETE = route<{ id: string }>(async (_request, params) =>
  deleteCampaign(id(params.id), await requireUser()),
);
