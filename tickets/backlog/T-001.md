# T-001 Verify monorepo tooling
Scaffold exists (pnpm, Turborepo, web, api, shared, compliance).
## Tasks
- Run `pnpm install`; commit lockfile.
- Make `pnpm build`, `typecheck` pass across workspaces.
- Add ESLint + Prettier + Vitest configs; wire `lint`/`test`.
- Add Tailwind + shadcn/ui init in apps/web (`components.json`, `cn` util, Button).
- Add GitHub Actions CI (install, lint, typecheck, test, build).
## Acceptance
- [ ] All turbo tasks green locally and in CI
- [ ] shadcn Button renders on web home
