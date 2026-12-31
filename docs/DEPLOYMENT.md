# LABIX Deployment Runbook

Production deployment for **thelabix.com**, following the **same pattern as FECOS**:
Cloudflare DNS + Pages for the web console, API + MySQL + nginx in Docker on a
single EC2 (t3.small) behind an Elastic IP, GitHub Actions CI/CD, S3 for
files/backups via an EC2 IAM role (no access keys), daily MySQL backup.

> **Status: LIVE (31 Dec 2026).** Deployed end to end, same FECOS pattern.
> Console `https://console.thelabix.com` (Cloudflare Pages) and API
> `https://api.thelabix.com` (EC2 Docker, Let's Encrypt TLS) are up and
> smoke-tested; Super Admin (lab code `000000`) verified against the live API.
> Decisions: D1 existing Urvir AWS `049768597314`, D2 `ap-south-1` (Mumbai),
> D3 `t3.small`. EIP `13.205.249.63`, instance `i-08f104b44c98dc234`, buckets
> `labix-prod-files-049768597314` / `labix-prod-backups-049768597314`.
> Remaining: on-device mobile app check (deferred by Mani). FECOS untouched.

---

## 1. Architecture

```
                         ┌─────────────────────────────┐
  Browser ──https──▶     │  Cloudflare                 │
                         │  • DNS (thelabix.com zone)  │
                         │  • Pages: labix-web          │
                         │    → console.thelabix.com    │
                         └───────────────┬──────────────┘
                                         │ api.thelabix.com (proxied, Full strict)
                                         ▼
                         ┌─────────────────────────────┐
  Mobile app ──https──▶  │  EC2 t3.small + Elastic IP   │
  (api.thelabix.com)     │  Docker Compose:             │
                         │   nginx (80/443, TLS)        │
                         │     └─▶ api (NestJS :3000)   │
                         │            └─▶ mysql (:3306) │  ← internal net only
                         │                  └ volume    │
                         └───────────────┬──────────────┘
                                         │ IAM instance role (no keys)
                                         ▼
                         ┌─────────────────────────────┐
                         │  S3: files + daily backups   │
                         └─────────────────────────────┘
```

| Surface | Hosting | Domain | Source |
|---|---|---|---|
| Web console | Cloudflare Pages | `console.thelabix.com` | `labix-web/` |
| API | Docker on EC2, nginx TLS | `api.thelabix.com` | `labix-api/` |
| Database | MySQL 8 container, named volume | internal only | compose |
| Mobile | Android/iOS build, points at API | — | `labix-mobile/` |

**Separation from FECOS:** Labix runs on its **own EC2 instance and its own
MySQL volume** — it does not share the running `fecos-api` box. Same AWS account
is fine (see decisions), but the compute and data are isolated.

---

## 2. Decisions (locked by Mani, 31 Dec 2026)

| # | Decision | Chosen | Reasoning |
|---|---|---|---|
| D1 | AWS account | **Existing Urvir `049768597314`**, separate EC2 + `labix/prod` tags | Fastest; matches "same as FECOS". Compute/data isolated from FECOS. |
| D2 | Region | **`ap-south-1` (Mumbai)** | Lab users in India; cuts ~200ms round-trip vs us-east-1 on every call. In-country data residency. |
| D3 | Instance size | **`t3.small`** 2 vCPU / 2 GB + 2 GB swap | Matches FECOS and pilot scale. Upgrade to t3.medium is a stop/change-type/start — no data migration. |

Everything else (domains, ports, CORS origin, API base URL) is fixed by the
brief and already baked into the config files.

### Live resources (provisioned 31 Dec 2026, ap-south-1, account 049768597314)

| Resource | Value |
|---|---|
| EC2 instance | `i-08f104b44c98dc234` (`labix-api`, t3.small, Ubuntu 24.04, 30 GB gp3) |
| Elastic IP | `13.205.249.63` |
| Security group | `sg-0caa7e31e2b9d5c48` (22 / 80 / 443) |
| IAM role / profile | `labix-ec2-role` (scoped S3 policy, no access keys) |
| S3 files bucket | `labix-prod-files-049768597314` (private) |
| S3 backups bucket | `labix-prod-backups-049768597314` (private, versioned) |
| API DNS | `api.thelabix.com` → `13.205.249.63` (DNS-only, for certbot HTTP-01) |
| SSH key | AWS key pair `labix-prod`; `~/.ssh/labix-prod.pem` on the admin Mac |
| Repo on box | `/opt/labix` · env file `/opt/labix/.env.prod` (chmod 600) |
| Web console | Cloudflare Pages `labix-web`, `console.thelabix.com`, Pages env `VITE_API_URL=https://api.thelabix.com/api` |

---

## 3. Prerequisites checklist

- [ ] Hostinger access for **thelabix.com** (Active, expires 2027-12-31, auto-renew on).
- [ ] Access to the existing Urvir **Cloudflare** account (`urvirtechnologies@gmail.com`).
- [ ] AWS access per **D1**.
- [ ] GitHub repo for this codebase with Actions enabled.
- [ ] Decisions D1–D3 made.

---

## 4. Go-live sequence (exact order)

### 4.1 Add the zone to Cloudflare
1. Cloudflare dashboard (Urvir account) → **Add a site** → `thelabix.com` → Free plan.
2. Cloudflare shows two assigned nameservers (e.g. `xxx.ns.cloudflare.com`). Note them.

### 4.2 Point Hostinger at Cloudflare
3. Hostinger → Domains → thelabix.com → **Nameservers** → change from
   `apollo/athena.dns-parking.com` to the two Cloudflare nameservers from 4.1.
4. Wait for Cloudflare to report the zone **Active** (minutes–hours). Nothing
   else works until this flips.

### 4.3 Web console on Cloudflare Pages
5. Cloudflare → **Workers & Pages → Create → Pages → Connect to Git** → this repo.
6. Build settings (see table in §5). Set env var `VITE_API_URL=https://api.thelabix.com/api`.
7. First deploy builds from `main`. Confirm the `*.pages.dev` preview loads.
8. Pages → Custom domains → add **`console.thelabix.com`**. Cloudflare creates
   the CNAME automatically since the zone is in the same account.
   - (CI alternative: `.github/workflows/deploy-web.yml` publishes via wrangler.
     Use **either** the Pages Git integration **or** the workflow, not both.)

### 4.4 Provision the EC2 box
9. Launch EC2 in the region from **D2**: Ubuntu 22.04 LTS, **t3.small**, 20–30 GB gp3 EBS.
10. **Security group** (see §6) — ports 80, 443 open to the internet; 22 to your IP only.
11. Allocate an **Elastic IP** and associate it with the instance.
12. Attach the **IAM instance role** from §7 (S3 access, no keys).
13. SSH in, add 2 GB swap (t3.small headroom), install Docker + compose plugin:
    ```bash
    sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile \
      && sudo mkswap /swapfile && sudo swapon /swapfile \
      && echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
    curl -fsSL https://get.docker.com | sudo sh
    sudo usermod -aG docker $USER   # re-login after this
    ```

### 4.5 API DNS
14. Cloudflare → DNS → `A api → 13.205.249.63`, **DNS-only (grey cloud)** so
    the Let's Encrypt HTTP-01 challenge can reach the origin on port 80.
    (Optional later: move behind the Cloudflare proxy and switch nginx to a
    Cloudflare Origin Certificate — not required for the certbot path.)

### 4.6 First deploy (actual paths)
The user-data bootstrap already installed Docker/git/AWS CLI, cloned the repo to
`/opt/labix`, and created an empty `/opt/labix/.env.prod` (chmod 600). It writes
`/opt/labix/bootstrap.done` when finished — wait for that before deploying.

15. Fill `/opt/labix/.env.prod` with real secrets (the admin Mac copies them
    from `~/.labix-prod/compose.env` via `scp`). Buckets:
    `S3_BUCKET=labix-prod-files-049768597314`,
    `BACKUP_S3_BUCKET=labix-prod-backups-049768597314`. Secrets live **only** in
    this file on the server — never in the repo.
16. **TLS (certbot, one-time).** Seed a throwaway self-signed cert so nginx can
    boot on :443, bring the stack up, then replace it with a real Let's Encrypt
    cert and reload:
    ```bash
    cd /opt/labix
    D=deploy/certbot/conf/live/api.thelabix.com
    mkdir -p "$D" deploy/certbot/www
    openssl req -x509 -nodes -newkey rsa:2048 -days 1 \
      -keyout "$D/privkey.pem" -out "$D/fullchain.pem" -subj "/CN=api.thelabix.com"
    docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
    rm -rf deploy/certbot/conf/live/api.thelabix.com \
           deploy/certbot/conf/archive/api.thelabix.com \
           deploy/certbot/conf/renewal/api.thelabix.com.conf
    docker compose -f docker-compose.prod.yml --profile certbot --env-file .env.prod run --rm \
      certbot certonly --webroot -w /var/www/certbot -d api.thelabix.com \
      --email admin@thelabix.com --agree-tos --no-eff-email --non-interactive
    docker compose -f docker-compose.prod.yml --env-file .env.prod exec nginx nginx -s reload
    ```
    The API entrypoint runs `prisma migrate deploy` automatically on boot.
17. **Seed once** (Super Admin + master library) — deliberate one-off:
    ```bash
    docker compose -f docker-compose.prod.yml --env-file .env.prod exec api npm run db:seed
    ```

### 4.7 Backups + CI secrets
18. Add the daily backup cron (§8); retention via S3 lifecycle on the backups bucket.
19. GitHub secrets set: `EC2_HOST=13.205.249.63`, `EC2_USER=ubuntu`, `EC2_SSH_KEY`
    (from `labix-prod.pem`), plus repo variable `VITE_API_URL`. Web deploys run via
    the Pages Git integration (the wrangler workflow was removed). Push to `main`
    now auto-deploys the API to EC2 and rebuilds the Pages console.

### 4.8 Smoke tests
23. `curl https://api.thelabix.com/api/health` → `{"status":"ok","service":"labix-api"}`.
24. Open `https://console.thelabix.com`, log in as Super Admin (lab code `000000`
    + seeded mobile + PIN), create a test lab, confirm CORS works (no console errors).
25. Run the API smoke scripts against the box if desired (`labix-api/scripts/`).

### 4.9 Mandatory mobile check (Mani instruction)
26. **After deployment, a mobile app check against the live API is mandatory.**
    Build a release APK — it defaults to `https://api.thelabix.com/api` now:
    ```bash
    cd labix-mobile && flutter build apk --release
    ```
    Install on a device, log in, and exercise the core flow (login → worklist →
    collection → verify) against production. Do not consider go-live complete
    until this passes. (Local dev still overrides with
    `--dart-define=LABIX_API_URL=http://10.0.2.2:3000/api`.)

---

## 5. Cloudflare Pages settings (labix-web)

| Setting | Value |
|---|---|
| Framework preset | None / Vite |
| Root directory | `labix-web` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node version | `22` (set `NODE_VERSION=22` if needed) |
| Env var | `VITE_API_URL = https://api.thelabix.com/api` |
| SPA fallback | handled by `labix-web/public/_redirects` (`/* → /index.html 200`) |

CORS: the API must allow the console origin. `CORS_ORIGIN=https://console.thelabix.com`
is already the default in `.env.prod.example` and flows into the container.

---

## 6. EC2 security group

| Port | Source | Why |
|---|---|---|
| 443 | `0.0.0.0/0` | HTTPS API (ideally restrict to Cloudflare IP ranges for defence in depth) |
| 80 | `0.0.0.0/0` | HTTP → HTTPS redirect / ACME if certbot path chosen |
| 22 | your admin IP /32 | SSH |

MySQL (3306) is **not** in the security group and has **no host port** in compose —
it is reachable only on the internal Docker network. Hardening option: set
Cloudflare → "Allowed IPs" or an AWS SG rule limiting 443 to
[Cloudflare's published ranges](https://www.cloudflare.com/ips/) so the origin
can't be hit directly.

---

## 7. S3 + IAM (instance role, no access keys)

**Status: design only — no upload code exists yet.** A repo scan found no file
upload, multer, aws-sdk, or S3 usage in API, web, or mobile (only a "photo not
mandatory in pilot" comment in `reports/dto.ts`). Reports are generated live from
the DB, no stored PDFs. So S3 is provisioned now for two forward-looking needs:

1. **Daily MySQL backups** (used immediately by §8).
2. **Future collector photos / attachments** when that feature lands.

Design:
- Buckets (region per D2): `labix-prod-files` (future uploads), `labix-prod-backups`
  (or one bucket with `files/` and `mysql/` prefixes).
- Block all public access; enable default encryption (SSE-S3).
- **IAM instance role** attached to the EC2 — the app and backup script get
  credentials from instance metadata, so **no access keys are ever stored**.
  `AWS_REGION` / `S3_BUCKET` / `BACKUP_S3_BUCKET` are passed as plain env (not secrets).
- Minimal policy: `s3:PutObject`, `s3:GetObject`, `s3:ListBucket` scoped to the
  two bucket ARNs. Widen only when the upload feature is built.

---

## 8. Daily MySQL backup

`scripts/backup-mysql.sh` dumps the DB from the container, gzips it, and uploads
to `s3://$BACKUP_S3_BUCKET/mysql/` using the instance role. Cron on the box:

```cron
# 02:30 IST daily
0 21 * * * cd /home/ubuntu/LABIX && ./scripts/backup-mysql.sh >> /var/log/labix-backup.log 2>&1
```
(21:00 UTC = 02:30 IST). **Retention:** enforce with an S3 lifecycle rule on the
`mysql/` prefix (e.g. expire after 30 days, or transition to Glacier after 7).
The script also prunes local dumps older than `LOCAL_KEEP_DAYS` (default 7).

**Restore:**
```bash
aws s3 cp s3://labix-prod-backups/mysql/<file>.sql.gz .
gunzip -c <file>.sql.gz | docker compose -f docker-compose.prod.yml --env-file .env.prod \
  exec -T mysql mysql -uroot -p"$MYSQL_ROOT_PASSWORD" labix
```

---

## 9. Update & rollback

**Update** (also automated by GitHub Actions on push to `main`):
```bash
cd /opt/labix && git pull --ff-only
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build api nginx
```
Migrations apply automatically via the entrypoint.

**Rollback** (app code — data migrations are forward-only):
```bash
cd /opt/labix && git checkout <previous-good-sha>
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build api nginx
```
If a release included a destructive migration, restore from the latest backup
(§8) after rolling back code. Take a manual backup before any risky deploy.

---

## 10. Tenant-subdomain Worker — assessment

**Not needed.** Tenancy is resolved at login by **Lab Code + Mobile + PIN**
(`auth.service.ts`), and the whole app is served from a single
`console.thelabix.com`. A repo scan found **no host/subdomain-based tenant
routing** anywhere. A Cloudflare Worker for per-tenant subdomains
(`<lab>.thelabix.com`) would only be worth building if the product later wants
white-label per-lab URLs. Documented as **optional / future**; nothing prepared.

---

## 11. Estimated monthly cost

**Estimates only — verify against the AWS pricing calculator for the chosen
region before committing.** Assumes D2 = ap-south-1 (Mumbai), D3 = t3.small,
on-demand. Domain is already paid (Hostinger, through 2027-12-31).

| Item | Assumption | Est. USD/mo |
|---|---|---|
| EC2 t3.small on-demand | 730 h, ap-south-1 | ~$19 |
| EBS gp3 root | 30 GB | ~$2.70 |
| Elastic IP | associated to running instance (free while attached) | $0 |
| S3 storage | backups + light files, ~5–10 GB | ~$0.25 |
| S3 requests / data transfer out | low pilot volume | ~$1–3 |
| Cloudflare Pages | Free tier (unlimited requests, 500 builds/mo) | $0 |
| Cloudflare DNS/CDN | Free plan | $0 |
| Domain | already paid | $0 |
| **Total** | | **~$23–27/mo** |

Notes / levers:
- **1-year Savings Plan / Reserved** on the t3.small cuts EC2 ~30–40%.
- us-east-1 (D2 option b) is ~10–15% cheaper on EC2 but adds latency for India users.
- t3.medium (D3 option b) roughly **doubles** the EC2 line to ~$38/mo.
- An unattached Elastic IP is billed (~$3.60/mo) — keep it associated.

---

## 12. Verification done in preparation

- `labix-web` production build: **passes** (`npm run build`, tsc + vite).
- `docker-compose.prod.yml`: **valid** (`docker compose config`).
- `docker-entrypoint.sh`, `scripts/backup-mysql.sh`: **shell syntax OK**.
- **Not yet verified locally:** the API Docker image build — the Docker daemon
  wasn't running on the prep machine. Verify on first `up --build` (step 4.6.19)
  or run `docker build labix-api` once the daemon is up.

---

## 13. Next step

**Awaiting Mani's confirmation** on decisions D1–D3 and the cost estimate.
Nothing is provisioned, no DNS changed, no charges incurred until then. On
confirmation, execute §4 in order; go-live is not complete until the mandatory
mobile check (§4.9) passes.
