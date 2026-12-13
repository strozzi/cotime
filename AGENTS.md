# AGENTS.md
Project: ArbeitsZeit (see docs/IMPLEMENTATION_PLAN.md – source of truth for legal rules).

## Layout
- apps/web (React/Vite/Tailwind/shadcn), apps/api (NestJS/Prisma), packages/shared, packages/compliance.
- Tickets: tickets/backlog → tickets/in-progress → tickets/done. One ticket per PR.

## Commands
`pnpm install`, `pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm test`, `pnpm typecheck` (all via turbo).

## Rules
- TypeScript strict. No `any`.
- Every business table has `practice_id UUID`; every query is scoped by it.
- Store UTC (TIMESTAMPTZ); convert to Europe/Berlin only at display/grouping.
- Legal rules live only in packages/compliance as pure, unit-tested functions.
- Never store medical diagnoses (AU: dates/status only).
- Manual time/shift edits require reason + manager approval and write an immutable audit_logs row.
- Never commit secrets; use .env (see .env.example).
- Keep changes atomic; update ticket acceptance checkboxes.
