# Lanternfall

A fantasy campaign for you and your friends that remembers everything. An AI Dungeon Master tells
the story, a rules engine written in code keeps it fair, and fights happen on a tactical grid map.

(Lanternfall is a working title. The project was called "AI Dungeon", which is the name of an
existing commercial game.)

## What you can do

- **Play together.** Up to six players join with a link, on a phone or a computer, with no sign-up.
- **Try anything.** Each round everyone says what their hero does, and the Dungeon Master resolves
  it all together. Uncertain things are settled by real dice.
- **Fight on a map.** Initiative, movement, cover, opportunity attacks, spells with areas of effect,
  conditions, death saves.
- **Build a hero.** Six ready-made ones, or choose class, species, background, abilities and skills.
  Heroes level from 1 to 5.
- **Come back next week.** Campaigns save after every action, with a journal and a recap for each
  session. Absent players' heroes step back and return later.
- **Play without AI.** "The Bell of Hollowmere" is a complete handwritten adventure with several
  endings. It costs nothing.

## Run it on your computer

You need Node 22 or newer. Nothing else: no accounts, no database, no keys.

```bash
npm install
npm run dev      # http://localhost:3000
```

Data is kept in `.data/`. To use the AI Dungeon Master, add a Claude API key on the account page
inside the app. It is encrypted before it is saved.

## Put it online

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for Vercel and Supabase, step by step.

## Work on it

```bash
npm run check      # formatting, lint, types, unit tests
npm run test:e2e   # plays the game in a real browser, desktop and phone
```

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how it fits together.

## Licence of the rules

This work includes material from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the
Coast LLC, available at <https://dnd.wizards.com/resources/systems-reference-document>. The SRD 5.1
is licensed under the [Creative Commons Attribution 4.0 International
License](https://creativecommons.org/licenses/by/4.0/legalcode). The rules here are a simplified
adaptation. This is an unofficial fan project, not affiliated with Wizards of the Coast.
