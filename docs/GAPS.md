# LABIX — Gaps Ledger

Running list of known gaps in the already-built scope (web + API). Status:
✅ fixed · 🔶 deferred (acceptable for pilot) · ⛔ blocked (needs decision).

_Last updated: 2026-12-25._

## Fixed
- ✅ **MANAGER role** added (enum + migration `add_manager_role`), RBAC, nav, staff form, role-based landing.
- ✅ **Super Admin login** unified onto `/login` (platform credentials handled internally); legacy `/super-admin/login` route retired (redirects to `/login`).
- ✅ **Reserved lab codes** (all-zero variants) rejected for tenant creation.
- ✅ **Role landing**: each role lands on its most useful page (Admin/Manager/Super Admin → dashboard, Receptionist → patients, Collector → collection, Technician → results, Pathologist → verification).
- ✅ **Patient → Invoice**: clicking a patient opens a New Invoice prefilled for them (previously navigated to an ignored query param).
- ✅ **Build output path** (NestJS dist) fixed by excluding `prisma/` from the TS build.

## Deferred (fine for the Vizag pilot)
- 🔶 **List pagination UI** — lists cap at 50 rows with server-side search; no page controls yet. Add when a lab exceeds ~50 active records in a view.
- 🔶 **Invoice cancel in UI** — API supports `POST /invoices/:id/cancel` (no payments); no button surfaced yet.
- 🔶 **Patient edit in UI** — API supports `PATCH /patients/:id`; web only registers/looks up. Add an edit form when needed.
- 🔶 **Web bundle size** (~850 kB) — single chunk; acceptable for an internal LAN app. Code-split with dynamic imports if first-load latency matters.
- 🔶 **Invoice number race** — `count+1` per tenant; fine at lab volume. Swap to a per-tenant counter row if two receptionists bill simultaneously.
- 🔶 **Test fixtures accumulate** — E2E/role scripts create throwaway tenants (`E2E*`, `ROLE*`). Harmless in dev; prune before any real data load.

## Blocked / needs decision
- ⛔ **labix-mobile business screens** — awaiting Zuzu's researched fields per role/screen (login shape, offline needs, barcode/GPS, per-screen field trims).
  - ✅ Scaffold done: Flutter clean architecture (core/domain/data/presentation), teal/navy/Inter theme, Dio API client with token + envelope unwrap, secure token storage, Riverpod auth state, GoRouter auth redirects, Lab Code + Mobile + PIN login, role-filtered bottom-nav shell, per-role landing, placeholder screens. `flutter analyze` clean, 6 tests pass.
  - Screens render placeholders until fields are confirmed.

## Notes
- The platform/Super-Admin sign-in mechanism is intentionally **not** documented in any tenant-facing surface. Keep it out of UI copy and docs; config lives only in gitignored `.env`.
- Secrets (DB password, Super Admin mobile/PIN) live only in gitignored `labix-api/.env`; `.env.example` carries placeholders.
