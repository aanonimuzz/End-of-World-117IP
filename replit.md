# END OF THE WORLD: 2030

Private classroom beta for a six-team strategy simulation about the UN Sustainable Development Goals.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server
- `pnpm --filter @workspace/end-of-the-world-2030 run dev` — run the web app
- `pnpm --filter @workspace/api-server run test` — run engine, access-control, graph, and submission uniqueness tests
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (ESM bundle) and Vite

## Where things live

- `artifacts/end-of-the-world-2030/` — React client, route UI, styles, and beta rules in `README.md`
- `artifacts/api-server/src/lib/gameConfig.ts` — configured game constants, branch catalog, and graph edges
- `artifacts/api-server/src/lib/gameEngine.ts` — pure simultaneous-resolution and ledger logic
- `artifacts/api-server/src/routes/rooms.ts` — room, authorization, submission, checkpoint, and projector APIs
- `artifacts/api-server/src/routes/reference.ts` — public bilingual rules and SDG reference response
- `lib/api-spec/openapi.yaml` — API source of truth; regenerate clients and schemas after edits
- `lib/db/src/schema/game.ts` — persistent room, membership, credential, submission, and checkpoint schema

## Architecture decisions

- Server-authoritative state is stored in PostgreSQL; the client cannot resolve a round or see another team's private draft.
- Public projector and reference routes are mounted before the signed-in room routes.
- The first authenticated user to create a room claims the beta's single teacher controller slot. Keep the app private.
- R0 allocations do not decay; R1–R6 use the configured decay rules.
- Restore checkpoints replace submissions with the saved set and pause the room.
- The solo sandbox runs rule-based deterministic bots through the engine without writing database records.

## Product

- Teachers create rooms, issue individual student credentials, control rounds, save/restore checkpoints, and export aggregate CSV data.
- Students share a team draft, request help by branch, and submit through the rotating authorized seat.
- The projector shows public capacities and directed graph relationships. The reference library includes configured branches, rules, and official SDG goal links.
- See `artifacts/end-of-the-world-2030/README.md` for implemented and provisional rules. Do not use real student data or publish this beta.

## User preferences

- Do not publicly deploy this project yet.
- Do not provision paid services without the user's approval.
- Do not add real student data or secrets to source files.

## Gotchas

- The API contract is code-generated: edit OpenAPI first, then run `pnpm --filter @workspace/api-spec run codegen`.
- Teacher role assignment is only a first-account bootstrap for private beta; replace it before any public launch.
- Several systems remain provisional or disabled; the artifact README lists them explicitly.

## Pointers

- The game must not claim unverified evidence, fabricated statistics, or invented Taiwan cases as verified facts.
- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
