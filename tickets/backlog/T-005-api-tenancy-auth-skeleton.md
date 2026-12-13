# T-005 NestJS tenancy & auth skeleton
## Tasks
- PrismaModule; request-scoped practice context from authenticated user (JWT).
- Guard/Prisma extension forcing `practice_id` filter on all queries.
- Roles: EMPLOYEE, MANAGER, ADMIN; RolesGuard.
- Config module (env validation), `/health` endpoint, global validation pipe.
- AuditLog service: writes immutable entry requiring reason + approver for manual edits.
## Acceptance
- [ ] Cross-tenant read test fails as expected (returns nothing)
- [ ] Manual edit without reason is rejected (400)
