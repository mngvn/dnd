import { describe, expect, it } from 'vitest';
import {
  activeHeroes,
  applyDmTurn,
  applyRecap,
  failJob,
  JOB_TIMEOUT_MS,
  applyCommand,
  rollChecks,
} from '@/game/campaign/reducer';
import { campaignSchema, toView } from '@/game/campaign/state';
import { premadeHero, maxHp } from '@/game/hero';
import { dmTurn, NOW, run, table } from './helpers';

const finish = (s: ReturnType<typeof table>, extra = {}) =>
  applyDmTurn(s, { turn: dmTurn(extra), checks: [], party: 'They try.' }, NOW);

describe('rounds', () => {
  it('waits for everyone, then asks the DM exactly once', () => {
    let s = table(['fighter', 'cleric']);
    s = run(s, 'u0', { type: 'act', text: 'I open the door' });
    expect(s.phase).toBe('exploration');
    s = run(s, 'u1', { type: 'act', text: 'I hold the lantern' });
    expect(s.phase).toBe('resolving');
    expect(s.job?.kind).toBe('round');
    expect(() => run(s, 'u0', { type: 'act', text: 'Wait' })).toThrow();
    s = finish(s);
    expect(s).toMatchObject({ phase: 'exploration', actions: {}, job: null, round: 2 });
    expect(s.log.filter((l) => l.kind === 'action')).toHaveLength(2);
  });

  it('never mutates the state it was given', () => {
    const s = table();
    const copy = structuredClone(s);
    run(s, 'u0', { type: 'act', text: 'Hello' });
    finish(s, { effects: [{ kind: 'gold', hero: null, amount: '5', item: null, trinket: null }] });
    expect(s).toEqual(copy);
  });

  it('lets the host move things along, but nobody else', () => {
    let s = table();
    expect(() => run(s, 'u0', { type: 'resolveNow' })).toThrow(/Nobody has chosen/);
    s = run(s, 'u1', { type: 'act', text: 'I listen' });
    expect(() => run(s, 'u1', { type: 'resolveNow' })).toThrow(/Only the host/);
    expect(run(s, 'u0', { type: 'resolveNow' }).phase).toBe('resolving');
  });

  it('keeps actions when the DM fails, and allows a retry', () => {
    let s = table(['fighter']);
    s = run(s, 'u0', { type: 'act', text: 'I knock' });
    expect(() => run(s, 'u0', { type: 'retryDm' })).toThrow(/still working/);
    const failed = failJob(s, s.job!.id, 'No credit left');
    expect(failed.dmError).toBe('No credit left');
    const again = run(failed, 'u0', { type: 'retryDm' });
    expect(again.actions).toEqual(s.actions);
    expect(again.job!.id).not.toBe(s.job!.id);
    expect(failJob(again, s.job!.id, 'late').dmError).toBeNull();
    expect(
      applyCommand(s, { id: 'u0' }, { type: 'retryDm' }, NOW + JOB_TIMEOUT_MS + 1).job!.id,
    ).toBeGreaterThan(s.job!.id);
  });
});

describe('absences', () => {
  it('does not wait for someone who stepped away', () => {
    let s = table(['fighter', 'cleric']);
    s = run(s, 'u0', { type: 'act', text: 'Onward' });
    s = run(s, 'u1', { type: 'setPresence', userId: 'u1', present: false });
    expect(s.phase).toBe('resolving');
    expect(activeHeroes(s).map((h) => h.userId)).toEqual(['u0']);
  });

  it('keeps absent heroes out of fights and XP', () => {
    let s = table(['fighter', 'cleric']);
    s = run(s, 'u1', { type: 'setPresence', userId: 'u1', present: false });
    s = finish(run(s, 'u0', { type: 'act', text: 'Fight' }), {
      encounter: { monsters: ['giantRat'], map: 'road' },
    });
    expect(s.combat?.combatants.u1).toBeUndefined();
  });

  it('will not leave an empty table, or let players remove each other', () => {
    const s = table(['fighter', 'cleric']);
    expect(() =>
      run(table(['fighter']), 'u0', { type: 'setPresence', userId: 'u0', present: false }),
    ).toThrow(/Somebody has to stay/);
    expect(() => run(s, 'u1', { type: 'setPresence', userId: 'u0', present: false })).toThrow(
      /Only the host/,
    );
  });
});

describe('what the DM may do', () => {
  const effect = (e: object) => ({ hero: null, amount: null, item: null, trinket: null, ...e });

  it('is clamped: story damage never kills, gold never goes negative', () => {
    let s = table(['wizard']);
    s = finish(s, {
      effects: [
        effect({ kind: 'damage', amount: '40d100' }),
        effect({ kind: 'gold', amount: '-99999' }),
      ],
    });
    expect(s.heroes.u0!.hp).toBe(1);
    expect(s.party.gold).toBe(0);
    s = finish(s, {
      effects: [effect({ kind: 'gold', amount: '999999' }), effect({ kind: 'heal', amount: '99' })],
    });
    expect(s.party.gold).toBe(60);
    expect(s.heroes.u0!.hp).toBe(maxHp(s.heroes.u0!));
  });

  it('ignores effects aimed at heroes who do not exist', () => {
    const s = table(['fighter']);
    const next = finish(s, {
      effects: [
        effect({ kind: 'damage', hero: 'Nobody', amount: '4d6' }),
        effect({ kind: 'gold', amount: 'lots' }),
      ],
    });
    expect(next.heroes.u0!.hp).toBe(s.heroes.u0!.hp);
  });

  it('rolls checks itself, one per hero, with sensible difficulty', () => {
    const s = table(['rogue']);
    const request = {
      hero: 'pip underbough',
      type: 'skill' as const,
      skill: 'stealth' as const,
      ability: null,
      dc: 900,
      edge: 'none' as const,
      stakes: 'Being seen',
    };
    const { checks, state } = rollChecks(s, [request, request, { ...request, hero: 'Ghost' }]);
    expect(checks).toHaveLength(1);
    expect(checks[0]).toMatchObject({ dc: 25, bonus: 7, total: checks[0]!.d20 + 7 });
    expect(state.rng).not.toBe(s.rng);
  });

  it('updates journal entries by title instead of duplicating them', () => {
    const entry = {
      kind: 'quest' as const,
      title: 'The Bell',
      body: 'It tolls.',
      status: 'active' as const,
    };
    let s = finish(table(), { journal: [entry] });
    s = finish(s, {
      journal: [{ ...entry, title: 'the bell', body: 'It is silent.', status: 'done' }],
    });
    expect(s.journal).toHaveLength(1);
    expect(s.journal[0]).toMatchObject({ status: 'done', body: 'It is silent.' });
  });

  it('keeps its memory bounded', () => {
    let s = table();
    for (let i = 0; i < 40; i++) s = finish(s);
    expect(s.memory.recent.length).toBeLessThanOrEqual(24);
    s = finish(s, {
      storySoFar: 'The party came to Hollowmere and learned that the bell rings by itself.',
    });
    expect(s.memory.recent).toHaveLength(4);
    expect(s.memory.summary).toContain('Hollowmere');
  });
});

describe('combat in a campaign', () => {
  it('enforces turns, shares XP, and hands back to the DM', () => {
    let s = finish(table(['fighter', 'cleric'], 3), {
      encounter: { monsters: ['giantRat', 'giantRat'], map: 'road' },
    });
    expect(s.phase).toBe('combat');
    const up = s.combat!.order[s.combat!.turnIndex]!;
    const other = up === 'u0' ? 'u1' : 'u0';
    expect(() => run(s, other, { type: 'combat', action: { do: 'endTurn' } })).toThrow(/turn/);
    expect(() => run(s, 'u0', { type: 'longRest' })).toThrow();
    for (const c of Object.values(s.combat!.combatants)) if (c.side === 'foe') c.hp = 1;
    for (let i = 0; i < 200 && s.phase === 'combat'; i++) {
      const id = s.combat!.order[s.combat!.turnIndex]!;
      const foe = Object.values(s.combat!.combatants).find((c) => c.side === 'foe' && !c.dead)!;
      s.combat!.combatants[id]!.pos = [
        { x: 0, y: -1 },
        { x: 0, y: 1 },
        { x: 1, y: 0 },
        { x: -1, y: 0 },
      ]
        .map((d) => ({ x: foe.pos.x + d.x, y: foe.pos.y + d.y }))
        .find(
          (p) =>
            p.y >= 0 &&
            !Object.values(s.combat!.combatants).some(
              (c) => c.id !== id && c.pos.x === p.x && c.pos.y === p.y,
            ),
        )!;
      s = run(s, id, { type: 'combat', action: { do: 'attack', target: foe.id } });
      if (s.phase === 'combat') s = run(s, id, { type: 'combat', action: { do: 'endTurn' } });
    }
    expect(s.phase).toBe('resolving');
    expect(s.job).toMatchObject({ kind: 'aftermath', outcome: 'victory' });
    expect(s.heroes.u0!.xp).toBe(25);
    expect(s.heroes.u0!.hp).toBeGreaterThan(0);
  });

  it('lets the host skip an absent player’s turn', () => {
    const s = finish(table(['fighter', 'cleric']), {
      encounter: { monsters: ['giantRat'], map: 'road' },
    });
    const next = run(s, 'u0', { type: 'skipTurn' });
    expect(
      next.combat!.turnIndex === s.combat!.turnIndex && next.combat!.round === s.combat!.round,
    ).toBe(false);
  });
});

describe('sessions', () => {
  it('ends with a recap and resumes where it stopped', () => {
    let s = run(table(), 'u0', { type: 'endSession' });
    expect(s.job?.kind).toBe('recap');
    s = applyRecap(s, 'They arrived at a crossroads.');
    expect(s.phase).toBe('lobby');
    s = run(s, 'u0', { type: 'beginSession' });
    expect(s).toMatchObject({ phase: 'exploration', session: { number: 2 } });
    expect(s.job).toBeNull();
  });

  it('replaces a fallen hero at the party’s level', () => {
    let s = table(['fighter', 'cleric']);
    expect(() => run(s, 'u1', { type: 'createHero', draft: premadeHero('bard') })).toThrow(
      /still in the story/,
    );
    s.heroes.u1!.status = 'dead';
    s.heroes.u0!.level = 3;
    s = run(s, 'u1', { type: 'createHero', draft: premadeHero('bard') });
    expect(s.heroes.u1).toMatchObject({ classId: 'bard', level: 3, status: 'alive' });
  });

  it('round-trips through its schema, and hides server-only state from players', () => {
    const s = table();
    expect(campaignSchema.parse(JSON.parse(JSON.stringify(s)))).toEqual(s);
    const view = toView(s) as Record<string, unknown>;
    for (const secret of ['rng', 'memory', 'script']) expect(view[secret]).toBeUndefined();
  });
});
