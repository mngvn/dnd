import Anthropic from '@anthropic-ai/sdk';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { claudeDm, toDmError } from '@/dm/claude';
import { costMicros } from '@/dm/pricing';
import { campaignContext, SYSTEM_PROMPT } from '@/dm/prompt';
import { DmError } from '@/dm/types';
import type { Settings } from '@/game/campaign/state';
import { premadeHero } from '@/game/hero';
import type { User } from '@/server/auth';
import {
  command,
  createCampaign,
  getSnapshot,
  join,
  listCampaigns,
  runJob,
  deleteCampaign,
} from '@/server/campaigns';
import { decrypt, encrypt, sign, unsign } from '@/server/crypto';
import { db } from '@/server/db/client';
import { users } from '@/server/db/schema';
import { keyHint, readKey, saveKey } from '@/server/keys';
import { rateLimit } from '@/server/rate-limit';
import { dmTurn, table } from './helpers';

const user = (n: number): User => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  name: `Player ${n}`,
  guest: true,
});
const [host, friend, stranger] = [user(1), user(2), user(3)] as [User, User, User];
const settings: Settings = {
  name: 'Bell',
  setting: 'heartlands',
  tone: 'gothic',
  limits: '',
  dm: 'adventure',
  model: 'best',
  monthlyCapCents: 500,
};

beforeAll(async () => {
  vi.stubEnv('LOCAL_DATA_DIR', 'memory');
  await (
    await db()
  )
    .insert(users)
    .values([host, friend, stranger].map(({ id, name }) => ({ id, name })));
});

describe('secrets', () => {
  it('round-trips, and refuses tampering or another owner', () => {
    const sealed = encrypt('sk-ant-secret', 'alice');
    expect(sealed).not.toContain('secret');
    expect(decrypt(sealed, 'alice')).toBe('sk-ant-secret');
    expect(() => decrypt(sealed, 'mallory')).toThrow();
    expect(() => decrypt(`${sealed.slice(0, -2)}xx`, 'alice')).toThrow();
    expect(encrypt('same', 'a')).not.toBe(encrypt('same', 'a'));
  });

  it('signs session cookies', () => {
    expect(unsign(sign('abc'))).toBe('abc');
    expect(unsign(`abd.${sign('abc').split('.')[1]}`)).toBeNull();
    expect(unsign('abc')).toBeNull();
  });

  it('stores only an encrypted key and a hint', async () => {
    await saveKey(host.id, 'sk-ant-api03-abcdefghijklmnop-WXYZ');
    expect(await keyHint(host.id)).toBe('WXYZ');
    expect(await readKey(host.id)).toBe('sk-ant-api03-abcdefghijklmnop-WXYZ');
    expect(await readKey(friend.id)).toBeNull();
  });
});

describe('campaign service', () => {
  it('plays from creation to a resolved round with two players', async () => {
    const id = await createCampaign(host, settings);
    const { code } = (await getSnapshot(id, host.id))!;
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    expect(await join(friend, code.toLowerCase())).toBe(id);
    await expect(join(friend, 'NOPE99')).rejects.toThrow(/No campaign/);

    await command(id, host, { type: 'createHero', draft: premadeHero('fighter') });
    await command(id, friend, { type: 'createHero', draft: premadeHero('rogue') });
    const begun = await command(id, host, { type: 'beginSession' });
    expect(begun.jobId).not.toBeNull();
    await runJob(id, begun.jobId!);
    let snapshot = (await getSnapshot(id, friend.id))!;
    expect(snapshot.view).toMatchObject({
      phase: 'exploration',
      scene: { title: 'The Bell at Dusk' },
    });

    // Both act at the same moment: neither is lost, and only one of them starts the DM.
    const both = await Promise.all([
      command(id, host, { type: 'act', text: 'Search the square for tracks' }),
      command(id, friend, { type: 'act', text: 'Search the square for tracks' }),
    ]);
    const jobs = both.map((r) => r.jobId).filter((j) => j !== null);
    expect(jobs).toHaveLength(1);
    // Running the same job twice must only apply once.
    await Promise.all([runJob(id, jobs[0]!), runJob(id, jobs[0]!)]);
    snapshot = (await getSnapshot(id, host.id))!;
    expect(snapshot.view.round).toBe(2);
    expect(snapshot.view.scene?.checks).toHaveLength(2);

    expect(await getSnapshot(id, host.id, snapshot.version)).toBeNull();
    expect((await listCampaigns(friend.id))[0]).toMatchObject({
      isHost: false,
      hero: 'Pip Underbough',
    });
  });

  it('keeps outsiders out', async () => {
    const id = await createCampaign(host, settings);
    await expect(getSnapshot(id, stranger.id)).rejects.toThrow(/no longer exists/);
    await expect(command(id, stranger, { type: 'chat', text: 'hi' })).rejects.toThrow(
      /no longer exists/,
    );
    await expect(deleteCampaign(id, stranger)).rejects.toThrow(/Only the host/);
    await deleteCampaign(id, host);
    await expect(getSnapshot(id, host.id)).rejects.toThrow();
  });

  it('will not start a Claude campaign without a key', async () => {
    const id = await createCampaign(friend, { ...settings, dm: 'claude' });
    await command(id, friend, { type: 'createHero', draft: premadeHero('bard') });
    await expect(command(id, friend, { type: 'beginSession' })).rejects.toThrow(/API key/);
  });

  it('limits request rates per window', async () => {
    const now = 1_800_000_000_000;
    for (let i = 0; i < 3; i++) await rateLimit('t', 3, now);
    await expect(rateLimit('t', 3, now)).rejects.toThrow(/Slow down/);
    await expect(rateLimit('t', 3, now + 60_000)).resolves.toBeUndefined();
  });
});

describe('Claude as Dungeon Master', () => {
  const reply = (text: string, extra: object = {}) => ({
    model: 'claude-opus-5-6',
    stop_reason: 'end_turn',
    content: [
      { type: 'thinking', thinking: '' },
      { type: 'text', text },
    ],
    usage: {
      input_tokens: 1000,
      output_tokens: 500,
      cache_read_input_tokens: 2000,
      cache_creation_input_tokens: 0,
    },
    ...extra,
  });
  const setup = (response: unknown, checkBudget = async () => {}) => {
    const create = vi.fn().mockResolvedValue(response);
    const onUsage = vi.fn().mockResolvedValue(undefined);
    const dm = claudeDm({
      apiKey: 'k',
      model: 'best',
      onUsage,
      checkBudget,
      client: { beta: { messages: { create } } } as never,
    });
    return { dm, create, onUsage };
  };
  const state = table(['fighter']);
  state.settings.limits = 'spiders';
  state.actions.u0 = 'I open the door';
  const ctx = { state, job: { id: 1, kind: 'round' as const, startedAt: 0, outcome: null } };

  it('sends the rules, limits and actions, and parses the reply', async () => {
    const { dm, create, onUsage } = setup(reply(JSON.stringify(dmTurn({ title: 'The Door' }))));
    const { turn } = await dm.narrate(ctx, []);
    expect(turn.title).toBe('The Door');
    const request = create.mock.calls[0]![0];
    expect(request).toMatchObject({
      model: 'claude-opus-5-6',
      fallbacks: 'default',
      output_config: { effort: 'medium' },
    });
    const sent = JSON.stringify(request.messages);
    expect(sent).toContain('spiders');
    expect(sent).toContain('I open the door');
    expect(request.system[0].text).toBe(SYSTEM_PROMPT);
    expect(onUsage).toHaveBeenCalledOnce();
  });

  it('counts the cost of replies it cannot use', async () => {
    for (const bad of [
      reply('{"nope":'),
      reply('', { stop_reason: 'refusal' }),
      reply('{}', { stop_reason: 'max_tokens' }),
    ]) {
      const { dm, onUsage } = setup(bad);
      await expect(dm.narrate(ctx, [])).rejects.toBeInstanceOf(DmError);
      expect(onUsage).toHaveBeenCalledOnce();
    }
  });

  it('stops before spending once the cap is reached', async () => {
    const { dm, create } = setup(reply('{}'), async () => {
      throw new DmError('cap');
    });
    await expect(dm.narrate(ctx, [])).rejects.toThrow('cap');
    expect(create).not.toHaveBeenCalled();
  });

  it('explains API failures without leaking details', () => {
    const headers = new Headers();
    expect(
      toDmError(new Anthropic.AuthenticationError(401, {}, 'bad key sk-ant-123', headers)).message,
    ).not.toContain('sk-ant');
    expect(
      toDmError(
        new Anthropic.BadRequestError(
          400,
          {
            type: 'error',
            error: { type: 'invalid_request_error', message: 'Your credit balance is too low' },
          },
          undefined,
          headers,
        ),
      ).message,
    ).toMatch(/out of credit/);
  });

  it('prices usage', () => {
    const usage = {
      model: 'claude-opus-5-6',
      inputTokens: 1e6,
      outputTokens: 1e6,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    };
    expect(costMicros(usage)).toBe(24_000_000);
    expect(costMicros({ ...usage, model: 'something-new' })).toBe(30_000_000);
  });

  it('tells the DM who is away', () => {
    const s = table(['fighter', 'bard']);
    s.present = ['u0'];
    expect(campaignContext(s)).toMatch(/Away for now.*Lisette Quill/);
  });
});
