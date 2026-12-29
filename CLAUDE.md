# Lanternfall

Multiplayer fantasy campaign: Next.js 16 (App Router), React 19, strict TypeScript, Tailwind 4,
Drizzle on Postgres, Supabase for sign-in and realtime. Read `docs/ARCHITECTURE.md` first.

## Commands

```bash
npm run dev        # needs no setup; embedded database in .data/
npm run check      # format, lint, types, unit tests: run before every commit
npm run test:e2e   # builds, then plays the game on desktop and phone
npm run db:generate # after editing src/server/db/schema.ts
```

## Rules

- `src/game` is pure. No imports from the app, server or framework, no `Math.random`, no
  `Date.now`. Pass in an `Rng` and a time. ESLint enforces this.
- Game rules go in `src/game` with a test. Components only draw state and send commands.
- Never trust the AI's output. Everything it proposes is validated in `applyDmTurn`.
- New player actions are a new entry in `commandSchema` and a case in `applyCommand`.
- Stored campaigns must keep loading: give new state fields a `.default()`.
- API keys: only `src/server/keys.ts` touches them. Never log or return one.
- Errors meant for players are `RuleError` or `AppError`, in plain language that says what to do.
- Every screen must work at phone width and with a keyboard.
- Do not create pull requests unless asked.
