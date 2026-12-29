# Architecture

```
browser ── command ──▶ API route ──▶ applyCommand (pure rules) ──▶ Postgres
   ▲                                        │
   │                                        └─ job? ──▶ Dungeon Master ──▶ applyDmTurn (pure rules)
   └── "version 12 exists" ◀── Supabase Realtime (or polling)
```

## The parts

| Folder           | What it does                                                                     |
| ---------------- | -------------------------------------------------------------------------------- |
| `src/game`       | The rules: heroes, combat, campaign flow, content. Pure code, no I/O.            |
| `src/dm`         | Dungeon Masters behind one interface: Claude, and the handwritten adventure.     |
| `src/server`     | Database, sign-in, encryption, rate limits, saving. Never imported by a browser. |
| `src/components` | The interface. It sends commands and draws what comes back.                      |
| `src/app`        | Pages and API routes. Thin.                                                      |

## Decisions worth knowing

**The AI tells the story; code decides the outcome.** For each round the DM first says which
actions need a check and how hard they are. The server rolls. Then the DM narrates the results it is
given. It can propose damage, items, gold, XP and fights, in a fixed format, and
`src/game/campaign/reducer.ts` validates and limits every one. The DM cannot kill a hero outside
combat, hand out unlimited gold, or start a fight the party has no chance in.

**A campaign is one document.** The whole state is one JSON value with a version number. A command
loads it, computes the next state with a pure function, and saves only if the version has not moved.
If it has, it computes again. Two players acting at the same moment both succeed.

**All randomness is seeded.** The dice state is stored with the campaign, so any result can be
replayed in a test. `Math.random` and `Date.now` are lint errors in `src/game`.

**DM work is a job.** Asking an AI takes seconds, so the command returns at once and the work
continues with `after()`. The job id is stored with the campaign. A result is applied only if that
job is still the current one, so retries never apply twice, and a crashed job can be retried.

**Browsers are told that something changed, not what.** The realtime message is only a version
number. Each browser then fetches what it may see. Polling covers lost messages.

**API keys belong to the host.** They are encrypted with AES-256-GCM, bound to the user, never
returned to a browser and never logged. Each campaign has a monthly cap, checked before every
request, using recorded token usage.

**The database is closed.** Row-level security is on for every table with no policies, so the public
Supabase key can read nothing. All access goes through the server.

**Highlights use the rules.** The battle map calls the same functions as the engine
(`src/game/combat/grid.ts`, `targeting.ts`), so it never offers a move the server would refuse.

## Playing with a Claude subscription

Anthropic does not allow other apps to sign people in with a Claude Pro or Max account. The allowed
route is the other way round: a connector (a remote MCP server) that lets the host's own Claude app
run the game by reading the scene and submitting turns. The `DungeonMaster` interface and the job
system were shaped for that: a connector would read the pending job and submit a `DmTurn`. It is not
built yet.
