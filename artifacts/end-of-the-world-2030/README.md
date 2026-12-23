# END OF THE WORLD: 2030

Private classroom beta for a six-team strategy simulation. The app uses the
shared API service and PostgreSQL; room state, one-use join credentials
(hashes only), team submissions, and teacher checkpoints persist server-side.
This project is not approved for public deployment.

## Current functional slice

- Clerk sign-in for teachers and students.
- The first authenticated account to create a room claims the single teacher
  controller slot. Keep the app private and make the teacher account first.
  Multi-teacher administration is not implemented.
- Six fixed teams and 24 server-owned branches.
- Eleven individual, one-use student credentials: five two-seat teams and one
  solo team. Credential values are shown only when issued; only hashes persist.
  Issuing again rotates all unclaimed credentials.
- Teacher room creation, difficulty selection, start/pause/reopen/end, and
  atomic six-team round resolution.
- Shared assistance and decision drafts. Only the seat assigned for that round
  may finalize a team's submission. A second final submission is rejected;
  request retries with the same idempotency key do not duplicate a decision.
- Room-code projector route. Its server response omits all team GC and private
  drafts. It shows global branch capacities and aggregate submission status.
- Team workspaces only receive their own branch capacities and GC.
- Teacher checkpoints preserve room state and submissions. Restore replaces
  the live room state and submission set with the selected snapshot and pauses
  the room. The teacher sees a confirmation before restoring.
- Teacher CSV export includes team and branch aggregates only; it excludes
  student identities, credentials, and private drafts.
- Bilingual English / Traditional Chinese interface and an accessible reference
  library with official UN goal links and configured game values.

## Supplied engine values

| Difficulty | Start GC | Income | Reserve cap | Round clock |
|---|---:|---:|---:|---:|
| Beginner | 36 | 12 | 12 | 15 min |
| Easy | 32 | 10 | 10 | 12 min |
| Normal | 28 | 9 | 8 | 8 min |
| Intermediate | 25 | 8 | 6 | 8 min |
| Hard | 24 | 7 | 4 | 7 min |
| Survival | 24 | 5 | 2 | 6 min |

R0 is the initial allocation and is exempt from reserve caps and decay. R1–R6
are opened by the teacher. GC capacity costs are cumulative:
`[0,1,2,3,4,5,7,9,11,14,17]`. Round income adds the configured income and
prior productivity `max(0, capacity - 6)` per branch, then subtracts one GC per
unresolved zero-capacity branch. Reserve overflow is discarded when the next
round opens.

The engine uses the supplied branch decay, positive and negative directed
edges, Tier I and Tier III thresholds, and one-wave collapse spillovers. All
six teams must finalize both phases before the teacher can resolve. GC aid is
one-to-one, and incoming aid cannot fund a same-round investment or transfer.
The engine reports raw GDS points by team and in total; it does not present
those values as the final composite score.

## Provisional rules and missing content

- Tier II restore mappings are not specified. The supplied unlock gate and
  1–2 GC range are shown, but Tier II purchases are disabled.
- Tier I and Tier III perk GC costs are not specified. Their supplied
  thresholds/effects are documented, but perk purchase controls are not active.
- Mastery perks are pending.
- The full composite GDS formula and recovery attribution are pending.
- History charts and round-by-round recovery attribution are not implemented.
- The 102 chance-card entries, verified evidence, card effects, and durations
  are not provided. The reference library shows `0 / 102` and the supplied
  probability values only; it does not fabricate cards or evidence.
- No sourced Taiwan case studies are included. Official UN SDG goal pages link
  to `https://sdgs.un.org/goals/goalN`; the app does not independently verify
  statistics or target claims.
- Loans, reconstruction stages, liquidation, active perk purchases,
  crisis-spillover timing, automatic round closure, midnight game-end behavior,
  and difficulty-specific collapse/critical-team clock penalties are not yet
  implemented.
- The public graph displays configured directed relationships and current
  branch values. Interactive edge filtering and projected status overlays are
  not yet implemented.
- The solo sandbox runs six deterministic rule-based bots through the same
  server engine. It accepts a seed, difficulty, and target round; it does not
  create or persist a room, and its bot strategy is only a testing heuristic.
- Classroom realtime updates use polling; reconnect is provided by query
  refresh. There is no WebSocket presence service.
- Round clocks store server deadlines, but automatic deadline enforcement and
  supplied penalty timing are pending.

Do not use this beta with real student data. Do not publish it until teacher
provisioning, the missing game rules, and privacy behavior have been reviewed.
