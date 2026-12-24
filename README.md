# LABIX

Multi-tenant lab management for small/rural diagnostic labs. Web + API now; mobile scaffolding to follow.

- **labix-api** — NestJS modular monolith + Prisma + MySQL
- **labix-web** — React + Vite + TypeScript, Bootstrap 5 / React-Bootstrap (teal `#0F766E`, Inter)
- **labix-mobile** — Flutter (architecture/theme scaffold only so far)

## What it does
Super Admin onboards labs (each with a mandatory first Admin). Lab staff sign in with
**Lab Code + Mobile + PIN** and work by role (Admin, Manager, Receptionist, Collector,
Lab Technician, Pathologist): patient registration, invoicing with partial payments,
sample collection → result entry → verification, and instant A4 reports. A shareable
report link unlocks **only after full payment**. Reports are generated live from the DB
(no stored PDFs). Audit trail throughout. WhatsApp is a placeholder (not wired).

## Prerequisites
Node 20+, a MySQL 8 instance. A helper script can run a throwaway project-local MySQL.

## Run it locally

```bash
# 1) Project-local MySQL (optional helper — creates datadir on port 3307, writes DATABASE_URL)
cd labix-api
cp .env.example .env            # then fill in the values (DB password, JWT secret, platform login)
./scripts/labix-db.sh init      # or point DATABASE_URL at your own MySQL and skip this

# 2) API
npm install
npx prisma migrate deploy       # apply schema
npm run db:seed                 # Super Admin + master test library
npm run start:prod              # http://localhost:3000/api

# 3) Web (new terminal)
cd ../labix-web
npm install
npm run dev -- --host 0.0.0.0   # http://localhost:5173  (proxies /api → :3000)
```

Open `http://localhost:5173`. Lab staff log in with their Lab Code + Mobile + PIN.

## Tests (API running)
```bash
cd labix-api
./scripts/e2e-smoke.sh          # full flow: auth → tenant → invoice → payment → report → workflow
./scripts/role-login-test.sh    # every role login returns the correct role
```

## Notes
- Money is stored as **paise** (integer) end to end.
- Secrets live only in `labix-api/.env` (gitignored); `.env.example` has placeholders.
- Field standards per module: [`docs/FIELD-STANDARDS.md`](docs/FIELD-STANDARDS.md). Known gaps: [`docs/GAPS.md`](docs/GAPS.md).
