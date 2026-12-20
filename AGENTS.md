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
- Always keep this `AGENTS.md` file updated whenever project architecture, scope, design tokens, or workflow decisions change.

## User Local Workspace & Sync
- User's local macOS repository folder: `/Users/jerry/DEV/github/rbeitszeit` (remote repo: `strozzi/cotime`).
- When giving local pull/open commands for macOS, always target `/Users/jerry/DEV/github/rbeitszeit`.

## Approved Design & v1 Architecture (see docs/architecture/01–05 & docs/design/)
- **Locked Design System:** Fresh Botanical Clinical-Spa (`docs/design/tokens.json`, `docs/design/DESIGN_SYSTEM.md`, `docs/design/ArbeitsZeit_Visual_Dossier.html`) — Porcelain `#F7F9F7`, Pure White `#FFFFFF`, Eucalyptus Sage `#3A6B5C` / `#E8F2EE`, Warm Peach `#E8927C` / `#FDEEE8`, Pine Charcoal `#1F2D28`, everyday German (`de-DE`), mobile-first PWA.
- **Approved v1 Scope:** Core employee management (**A1–A4**: Mitarbeiterakte, NRW weekly schedule, configurable vacation, DSGVO-safe eAU) + Multi-Tenant PostgreSQL RLS & DSGVO foundation (**D1–D4**). Live Clock-In/Out (**C1**) and **B1–B6 / C2–C3** are recorded for future versions.
- **Default Bundesland:** Nordrhein-Westfalen (`NW` / NRW, 11 statutory holidays).
- **Target Architecture:** Decoupled Frontend (PWA) ↔ `.NET` Backend communicating exclusively over HTTPS + OpenAPI 3.1 with PostgreSQL Row-Level Security (RLS) and OAuth 2.1 / OIDC auth (options pending final sign-off in `docs/architecture/04_TECH_STACK_AND_AUTH_OPTIONS.md`).

