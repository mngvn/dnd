'use client';

import { MODELS } from '@/dm/pricing';
import type { Settings } from '@/game/campaign/state';
import { SETTINGS, SETTING_IDS, TONES, TONE_IDS } from '@/game/content/scenes';
import { KeyForm } from './key-form';
import { Choices, Field } from './ui';

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  setting: 'heartlands',
  tone: 'heroic',
  limits: '',
  dm: 'claude',
  model: 'balanced',
  monthlyCapCents: 1000,
};

const MODEL_IDS = ['best', 'balanced', 'economy'] as const;

/** Campaign settings, shared by the "new campaign" page and the host's settings dialog. */
export function SettingsForm({
  value,
  onChange,
  keyHint,
  onKeyChange,
  started = false,
}: {
  value: Settings;
  onChange: (next: Settings) => void;
  keyHint: string | null;
  onKeyChange: (hint: string | null) => void;
  /** The kind of Dungeon Master and the setting are fixed once the story has begun. */
  started?: boolean;
}) {
  const set = <K extends keyof Settings>(key: K, next: Settings[K]) =>
    onChange({ ...value, [key]: next });
  const claude = value.dm === 'claude';
  return (
    <div className="space-y-7">
      <Field label="Campaign name">
        <input
          className="field"
          name="campaign"
          required
          maxLength={60}
          value={value.name}
          onChange={(e) => set('name', e.target.value)}
        />
      </Field>

      {!started && (
        <Choices
          legend="Who runs the game?"
          name="dm"
          value={value.dm}
          onChange={(v) => set('dm', v)}
          options={[
            {
              id: 'claude',
              name: 'Claude, your AI Dungeon Master',
              blurb:
                'An open world that reacts to anything you try. Needs your own Claude API key.',
            },
            {
              id: 'adventure',
              name: 'The Bell of Hollowmere',
              blurb: 'A handwritten adventure for an evening or two, with several endings. Free.',
            },
          ]}
        />
      )}

      {claude && (
        <>
          {!started && (
            <Choices
              legend="Setting"
              name="setting"
              value={value.setting}
              onChange={(v) => set('setting', v)}
              options={SETTING_IDS.map((id) => ({ id, ...SETTINGS[id] }))}
            />
          )}
          <Choices
            legend="Tone"
            name="tone"
            value={value.tone}
            onChange={(v) => set('tone', v)}
            options={TONE_IDS.map((id) => ({ id, ...TONES[id] }))}
          />
          <Field
            label="Anything to leave out?"
            hint="Topics your table does not want. The Dungeon Master treats these as hard limits."
          >
            <input
              className="field"
              maxLength={300}
              placeholder="Spiders, harm to animals..."
              value={value.limits}
              onChange={(e) => set('limits', e.target.value)}
            />
          </Field>
          <Choices
            legend="Storyteller quality"
            name="model"
            columns="sm:grid-cols-3"
            value={value.model}
            onChange={(v) => set('model', v)}
            options={MODEL_IDS.map((id) => ({
              id,
              name: MODELS[id].label,
              blurb: MODELS[id].blurb,
            }))}
          />
          <Field
            label="Monthly spending cap, in dollars"
            hint="The story pauses when this campaign reaches the cap."
          >
            <input
              className="field max-w-32"
              type="number"
              min={1}
              max={200}
              step={1}
              value={value.monthlyCapCents / 100}
              onChange={(e) =>
                set(
                  'monthlyCapCents',
                  Math.min(200, Math.max(1, Math.round(Number(e.target.value) || 1))) * 100,
                )
              }
            />
          </Field>
          <KeyForm hint={keyHint} onChange={onKeyChange} />
        </>
      )}
    </div>
  );
}
