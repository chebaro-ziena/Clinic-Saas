# Handoff

> Reusable template. At the end of each phase, overwrite the sections below for that phase.
> Keep the headings unchanged. Older handoffs remain available in git history.

## Phase
- **Phase:** <N - name>
- **Branch:** `phase-<N>-<short-name>`
- **Date:** <YYYY-MM-DD>
- **Status:** Ready for testing | In progress | Merged

## Summary
<One paragraph explaining what this phase delivers and why.>

## What was built
- <feature / module> (`path/to/file`)

## How to test
1. `pnpm install && pnpm prisma migrate dev`
2. `pnpm dev`
3. <manual steps to verify each feature>
4. `pnpm typecheck && pnpm lint && pnpm test`

## Environment variables
| Name | Purpose | New this phase? |
|------|---------|-----------------|
|      |         |                 |

## Database / migrations
- <migration name>: <what changed>

## Decisions & trade-offs
- <decision>: <why>

## Known issues / TODO
- <item>

## Next phase
- **Next:** <Phase N+1 - name>
- **Start with:** <first concrete steps>
