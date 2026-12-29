import { describe, expect, it } from 'vitest';
import { adventureDm, matchChoice, openChoices } from '@/dm/adventure';
import { STORY } from '@/dm/adventure/story';
import { applyDmTurn, rollChecks, applyCommand } from '@/game/campaign/reducer';
import { newCampaign, type CampaignState } from '@/game/campaign/state';
import { MAPS } from '@/game/content/maps';
import { MONSTERS } from '@/game/content/monsters';
import { premadeHero } from '@/game/hero';
import { Rng } from '@/game/rng';
import { NOW, run } from './helpers';

async function settle(s: CampaignState): Promise<CampaignState> {
  const ctx = { state: s, job: s.job! };
  const { state, checks } = rollChecks(s, (await adventureDm.adjudicate(ctx)).checks);
  const result = await adventureDm.narrate({ state, job: s.job! }, checks);
  return applyDmTurn(state, { ...result, checks, party: '' }, NOW);
}

describe('The Bell of Hollowmere', () => {
  it('has no dead ends or broken references', () => {
    const ids = new Set(Object.keys(STORY));
    for (const [id, node] of Object.entries(STORY)) {
      const outcomes = [
        ...node.choices.flatMap((c) => [c.success, ...(c.failure ? [c.failure] : [])]),
        ...(node.fight ? [node.fight.victory, node.fight.defeat] : []),
      ];
      for (const o of outcomes) expect(ids.has(o.to), `${id} leads to ${o.to}`).toBe(true);
      if (node.fight) {
        expect(MAPS[node.fight.map]).toBeDefined();
        for (const m of node.fight.monsters) expect(MONSTERS[m]).toBeDefined();
      } else if (!node.ending) {
        for (const flags of [[], ['key', 'bell', 'graveyard', 'name'], ['bell', 'graveyard']]) {
          expect(openChoices(node, flags).length, id).toBeGreaterThan(0);
        }
      }
    }
  });

  it('understands typed actions as well as exact picks', () => {
    const { choices } = STORY.arrival!;
    expect(matchChoice('Go straight to the church', choices)?.success.to).toBe('church');
    expect(matchChoice('I crouch and look for footprints', choices)?.check?.skill).toBe('survival');
    expect(matchChoice('I juggle', choices)).toBeNull();
  });

  it('can be finished by every kind of party, along many routes', async () => {
    const endings = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const rng = new Rng(seed * 31);
      let s = newCampaign(
        {
          name: 'Bell',
          setting: 'heartlands',
          tone: 'gothic',
          limits: '',
          dm: 'adventure',
          model: 'best',
          monthlyCapCents: 500,
        },
        { id: 'u0', name: 'P' },
        seed,
      );
      s = run(s, 'u0', {
        type: 'createHero',
        draft: premadeHero(
          rng.pick(['fighter', 'rogue', 'wizard', 'cleric', 'ranger', 'bard'] as const),
        ),
      });
      s = run(s, 'u0', { type: 'beginSession' });
      for (let step = 0; s.phase !== 'finished'; step++) {
        if (step > 400) throw new Error(`Seed ${seed} got stuck at ${s.script.node}`);
        if (s.phase === 'resolving') s = await settle(s);
        else if (s.phase === 'combat') {
          // Fights are covered elsewhere; here, end each one either way.
          const side = rng.next() < 0.7 ? 'foe' : 'party';
          for (const c of Object.values(s.combat!.combatants))
            if (c.side === side) Object.assign(c, { hp: 0, dead: side === 'foe', stable: true });
          s.combat!.outcome = side === 'foe' ? 'victory' : 'defeat';
          s = applyCommand(s, { id: 'u0' }, { type: 'skipTurn' }, NOW);
        } else {
          s = run(s, 'u0', { type: 'act', text: rng.pick(s.scene!.suggestions) });
        }
      }
      endings.add(s.journal.find((e) => e.title === 'The bell that rings itself')!.body);
      expect(s.heroes.u0!.level).toBeGreaterThanOrEqual(1);
    }
    expect(endings.size).toBeGreaterThan(1);
  });
});
