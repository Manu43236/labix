# LABIX Field Standards

Standard fields per module, tuned for small/rural diagnostic labs in India.
Principle: **minimal mandatory fields, sensible defaults, plain language.** Money
is stored as **paise** (integer) everywhere to avoid float errors.

These reflect the fields actually built into the API schema and web forms for the
modules completed so far. New modules get their fields decided before building.

---

## Auth / Users

| Field | Type | Req | Default | Why |
|---|---|---|---|---|
| Super Admin email | email | ✓ | — | Platform owner logs in with email+password |
| Super Admin password | string (≥6) | ✓ | — | Hashed (bcrypt), never stored plain |
| Staff name | string | ✓ | — | Who performed an action (audit) |
| Staff role | enum | ✓ | RECEPTIONIST | RBAC; one of ADMIN/MANAGER/RECEPTIONIST/COLLECTOR/TECHNICIAN/PATHOLOGIST |
| Staff mobile | 10 digits | ✓ | — | Lab-role login id (FECOS-style), unique per lab |
| Staff PIN | 4–6 digits | ✓ | — | Simple shared-device login; hashed |

> Lab staff never use email/password — **mobile + PIN** only, scoped by lab code.

## Tenant (Lab) onboarding — Super Admin only

| Field | Type | Req | Default | Why |
|---|---|---|---|---|
| Lab name | string | ✓ | — | Display + report header |
| Lab code | string (2–20) | ✓ | — | Staff type this at login; uppercased, unique |
| Phone | string | ✗ | — | Shown on report footer |
| Email | email | ✗ | — | Contact |
| City | string | ✗ | — | Pilot region grouping |
| Address | text | ✗ | — | Report header |
| **First Admin** (name, mobile, PIN) | object | ✓ | — | **Mandatory** — a lab cannot exist without ≥1 Admin; created atomically |

## Master Test Library (shared, Super Admin)

| Field | Type | Req | Default | Why |
|---|---|---|---|---|
| Code | string | ✓ | — | Short unique id (CBC, TSH); uppercased |
| Name | string | ✓ | — | Full investigation name |
| Category | ref | ✓ | — | Groups tests on reports (Hematology, etc.) |
| Sample type | enum | ✗ | BLOOD | Collection guidance |
| Unit | string | ✗ | — | e.g. g/dL |
| Ref range low / high | number | ✗ | — | Numeric reference interval |
| Ref range text | string | ✗ | — | For non-numeric results (Negative/Non-reactive) |
| Method | string | ✗ | — | Printed under the test name |
| Base price | paise | ✓ | 0 | Suggested price labs can override |

## Tenant Catalog (per-lab enable + price)

| Field | Type | Req | Default | Why |
|---|---|---|---|---|
| Enabled | bool | ✓ | false | Lab opts a test in/out |
| Price | paise | ✓ | base price | Lab-specific pricing |

## Patient (single-form registration)

| Field | Type | Req | Default | Why |
|---|---|---|---|---|
| Mobile | 10 digits | ✓ | — | Primary lookup key; unique per lab; type-to-autofill |
| Name | string | ✓ | — | Identity on report |
| Gender | enum | ✓ | — | Report + reference ranges |
| Age (years) | int 0–130 | ✓ | — | Simple; DOB deferred (rural-friendly) |
| Email | email | ✗ | — | Optional contact |
| Address | text | ✗ | — | Optional |

> Age-in-years (not DOB) is deliberate — faster at the counter, fewer errors.

## Invoice + Payments

| Field | Type | Req | Default | Why |
|---|---|---|---|---|
| Patient | ref | ✓ | — | Who the bill is for |
| Items (tests) | list | ✓ (≥1) | — | Each snapshots name+price at order time |
| Discount | paise | ✗ | 0 | Counter discount; cannot exceed subtotal |
| Number | string | auto | INV-00001 | Sequential per lab |
| Payment amount | paise | ✓ | — | Partial payments allowed; cannot exceed balance |
| Payment mode | enum | ✓ | CASH | CASH/UPI/CARD/BANK_TRANSFER |
| Payment reference | string | ✗ | — | UTR/txn id |

> Report link is minted and unlocked **only when status = PAID** (full payment).

## Result / Report

| Field | Type | Req | Default | Why |
|---|---|---|---|---|
| Result value | string | ✓ | — | Kept as string to allow "Negative", ranges, etc. |
| Result unit | string | ✗ | from test | Printed next to value |
| Reference range | string | ✗ | from test | Printed for interpretation |
| Flag | enum H/L/N | ✗ | N | Highlights abnormal values on report |
| Note | text | ✗ | — | Optional comment |

> Reports are generated **instantly from the DB** (no stored PDF), printed to **A4**.

## Collection Workflow (per test item)

Status flow: `PENDING → COLLECTED → RECEIVED → IN_PROGRESS → RESULTED → VERIFIED`.
Only **VERIFIED** results appear on the patient report.

## Notifications

WhatsApp is a **placeholder only** — not implemented. The report link is shown for
manual copy/share until a provider is wired.
