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

## Mobile — stubbed (documented, deferred for pilot)
- 🔶 **Barcode scanning** — collect form accepts barcodes by manual entry only; camera scanning (e.g. `mobile_scanner`) deferred. Not mandatory in pilot.
- 🔶 **GPS capture** — API stores `gpsLat/gpsLng`; mobile capture UI is a stub (needs `geolocator` + permissions). Shown as "coming soon".
- 🔶 **Photo capture/upload** — stubbed end to end; no server storage (consistent with no-PDF-storage stance). Needs an object store + `image_picker` when prioritised.

## Mobile — role screens built
- ✅ **Scaffold** (clean architecture, theme, Dio client, secure storage, Riverpod auth, GoRouter redirects, role-filtered nav, per-role landing).
- ✅ **Collector** — enriched queue + offline-first collect (shared_preferences persistence, pending-sync banner + retry, idempotent server replay, conflict-safe upsert-by-item). Offline-sync tests pass.
- ✅ **Technician** — numeric-first result entry (value/unit/ref/flag/note) in a compact sheet.
- ✅ **Receptionist** — register + quick bill + payment (guided 3-step New Visit) + invoices list with payment sheet.
- ✅ **Admin/Manager** — KPI dashboard (no charts) + sample pipeline counts.
- ✅ **Pathologist** — verification queue (review result + approve).
- 🔶 **Super Admin mobile** (`/overview`, `/labs`) — placeholders; platform console is desktop-first, not in pilot mobile scope.
- 🔶 **Mobile report view** (`/reports`) — placeholder; reports are A4/print (web). Add a mobile read view if field staff need it.

## Notes
- The platform/Super-Admin sign-in mechanism is intentionally **not** documented in any tenant-facing surface. Keep it out of UI copy and docs; config lives only in gitignored `.env`.
- Secrets (DB password, Super Admin mobile/PIN) live only in gitignored `labix-api/.env`; `.env.example` carries placeholders.
