'use client';

import { useState } from 'react';
import { CLASSES, CLASS_IDS, type ClassId } from '@/game/content/classes';
import { BACKGROUNDS, BACKGROUND_IDS, SPECIES, SPECIES_IDS } from '@/game/content/origins';
import { armorClass, createHero, maxHp, premadeHero, type HeroDraft } from '@/game/hero';
import {
  ABILITIES,
  ABILITY_NAMES,
  abilityModifier,
  POINT_BUY_BUDGET,
  POINT_BUY_COST,
  pointBuyCost,
  SKILLS,
  type Ability,
  type Skill,
} from '@/game/rules';
import { Choices, Dialog, ErrorNote, Field } from '../ui';
import { Portrait } from './emblem';

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`);

export function HeroCreator({
  onCreate,
  onClose,
  error,
  busy,
}: {
  onCreate: (draft: HeroDraft) => void;
  onClose: () => void;
  error: string | null;
  busy: boolean;
}) {
  const [draft, setDraft] = useState<HeroDraft | null>(null);
  return (
    <Dialog title={draft ? 'Your hero' : 'Choose a hero'} onClose={onClose} wide>
      {draft ? (
        <Editor
          draft={draft}
          onChange={setDraft}
          onBack={() => setDraft(null)}
          onCreate={() => onCreate(draft)}
          error={error}
          busy={busy}
        />
      ) : (
        <>
          <p className="mb-5 max-w-prose font-story text-lg">
            Pick the one that sounds like you. You can play them as they are, or change anything
            first.
          </p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CLASS_IDS.map((id) => {
              const premade = premadeHero(id);
              return (
                <li key={id}>
                  <button
                    type="button"
                    className="choice flex h-full w-full gap-3"
                    onClick={() => setDraft(premade)}
                  >
                    <Portrait classId={id} hp={1} max={1} />
                    <span>
                      <span className="block font-title text-xl">{premade.name}</span>
                      <span className="block font-bold text-accent">
                        {SPECIES[premade.species].name} {CLASSES[id].name}
                      </span>
                      <span className="mt-1 block leading-snug text-dim">{CLASSES[id].blurb}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Dialog>
  );
}

function Editor({
  draft,
  onChange,
  onBack,
  onCreate,
  error,
  busy,
}: {
  draft: HeroDraft;
  onChange: (draft: HeroDraft) => void;
  onBack: () => void;
  onCreate: () => void;
  error: string | null;
  busy: boolean;
}) {
  const [customising, setCustomising] = useState(false);
  const cls = CLASSES[draft.classId];
  const species = SPECIES[draft.species];
  const spent = pointBuyCost(draft.scores) ?? 0;
  const left = POINT_BUY_BUDGET - spent;
  const skillsLeft = cls.skillChoices - draft.skills.length;
  const ready = Boolean(draft.name.trim()) && skillsLeft === 0 && left >= 0;
  // The rules engine builds the preview, so what is shown is exactly what will be created.
  const preview = skillsLeft === 0 && left >= 0 ? createHero('preview', draft) : null;

  const setClass = (classId: ClassId) =>
    onChange({
      ...draft,
      classId,
      scores: { ...CLASSES[classId].scores },
      skills: premadeHero(classId).skills,
    });
  const toggleSkill = (skill: Skill) =>
    onChange({
      ...draft,
      skills: draft.skills.includes(skill)
        ? draft.skills.filter((s) => s !== skill)
        : [...draft.skills, skill],
    });
  const setScore = (ability: Ability, value: number) =>
    onChange({ ...draft, scores: { ...draft.scores, [ability]: value } });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onCreate();
      }}
      className="grid gap-8 lg:grid-cols-[1fr_300px]"
    >
      <div className="space-y-7">
        <Field label="Name">
          <input
            className="field"
            name="hero"
            maxLength={30}
            required
            value={draft.name}
            onChange={(e) => onChange({ ...draft, name: e.target.value })}
          />
        </Field>
        <Field
          label="Who are they?"
          hint="A line or two the Dungeon Master can weave into the story."
        >
          <textarea
            className="field font-story"
            rows={2}
            maxLength={400}
            value={draft.story}
            onChange={(e) => onChange({ ...draft, story: e.target.value })}
          />
        </Field>

        {!customising && (
          <button type="button" className="btn" onClick={() => setCustomising(true)}>
            Change class, species and abilities
          </button>
        )}
        {customising && (
          <>
            <Choices
              legend="Class"
              name="class"
              columns="sm:grid-cols-2"
              value={draft.classId}
              onChange={setClass}
              options={CLASS_IDS.map((id) => ({
                id,
                name: CLASSES[id].name,
                blurb: CLASSES[id].blurb,
              }))}
            />
            <Choices
              legend="Species"
              name="species"
              value={draft.species}
              onChange={(v) => onChange({ ...draft, species: v })}
              options={SPECIES_IDS.map((id) => ({
                id,
                name: SPECIES[id].name,
                blurb: `${SPECIES[id].trait.name}: ${SPECIES[id].trait.description}`,
              }))}
            />
            <Choices
              legend="Background"
              name="background"
              value={draft.background}
              onChange={(v) => onChange({ ...draft, background: v })}
              options={BACKGROUND_IDS.map((id) => ({
                id,
                name: BACKGROUNDS[id].name,
                blurb: `${BACKGROUNDS[id].blurb} Skilled in ${BACKGROUNDS[id].skills.map((s) => SKILLS[s].name).join(' and ')}.`,
              }))}
            />
            <fieldset>
              <legend className="mb-1.5 font-bold">
                Abilities{' '}
                <span className={left < 0 ? 'text-bad' : 'font-normal text-dim'}>
                  ({left} of {POINT_BUY_BUDGET} points left)
                </span>
              </legend>
              <ul className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
                {ABILITIES.map((a) => {
                  const base = draft.scores[a];
                  const total = base + (species.bonuses[a] ?? 0);
                  const nextCost = (POINT_BUY_COST[base + 1] ?? 99) - POINT_BUY_COST[base]!;
                  return (
                    <li key={a} className="flex items-center gap-2">
                      <span className="flex-1">
                        {ABILITY_NAMES[a]}
                        {cls.primary === a && <span className="text-accent"> (key)</span>}
                      </span>
                      <button
                        type="button"
                        className="btn btn-small size-11 p-0"
                        aria-label={`Lower ${ABILITY_NAMES[a]}`}
                        disabled={base <= 8}
                        onClick={() => setScore(a, base - 1)}
                      >
                        −
                      </button>
                      <output className="w-16 text-center tabular-nums">
                        <strong>{total}</strong>{' '}
                        <span className="text-dim">{signed(abilityModifier(total))}</span>
                      </output>
                      <button
                        type="button"
                        className="btn btn-small size-11 p-0"
                        aria-label={`Raise ${ABILITY_NAMES[a]}`}
                        disabled={base >= 15 || nextCost > left}
                        onClick={() => setScore(a, base + 1)}
                      >
                        +
                      </button>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
            <fieldset>
              <legend className="mb-1.5 font-bold">
                Class skills{' '}
                <span className={skillsLeft < 0 ? 'text-bad' : 'font-normal text-dim'}>
                  {skillsLeft === 0
                    ? '(all chosen)'
                    : skillsLeft > 0
                      ? `(choose ${skillsLeft} more)`
                      : `(remove ${-skillsLeft})`}
                </span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {cls.skills.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={draft.skills.includes(s)}
                    className="choice px-3 py-2"
                    onClick={() => toggleSkill(s)}
                  >
                    {SKILLS[s].name}
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        )}
      </div>

      <aside className="space-y-4 self-start lg:sticky lg:top-20">
        <div className="flex items-center gap-3">
          <Portrait classId={draft.classId} hp={1} max={1} size={64} />
          <p>
            <strong className="block font-title text-2xl leading-tight">
              {draft.name || 'Nameless'}
            </strong>
            {species.name} {cls.name}, {BACKGROUNDS[draft.background].name.toLowerCase()}
          </p>
        </div>
        {preview && (
          <p>
            {maxHp(preview)} hit points, armor class {armorClass(preview)}, moves {species.speed}{' '}
            tiles.
          </p>
        )}
        <ul className="space-y-2">
          {cls.features
            .filter((f) => f.level === 1)
            .map((f) => (
              <li key={f.name} className="leading-snug">
                <strong>{f.name}.</strong> <span className="text-dim">{f.description}</span>
              </li>
            ))}
        </ul>
        <button className="btn btn-primary w-full" disabled={!ready || busy}>
          Play {draft.name.trim().split(' ')[0] || 'this hero'}
        </button>
        <button type="button" className="btn btn-quiet w-full" onClick={onBack}>
          Choose someone else
        </button>
        <ErrorNote>{error}</ErrorNote>
      </aside>
    </form>
  );
}
