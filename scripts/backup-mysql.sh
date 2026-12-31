#!/usr/bin/env bash
# Daily LABIX MySQL backup → S3. Runs on the EC2 host via cron.
# Auth to S3 comes from the EC2 instance IAM role (no access keys).
# Retention is enforced by an S3 lifecycle rule (see docs/DEPLOYMENT.md); this
# script also prunes local dumps so the disk never fills.
set -euo pipefail

cd "$(dirname "$0")/.."            # repo root (where docker-compose.prod.yml lives)
set -a; [ -f .env.prod ] && . ./.env.prod; set +a

: "${BACKUP_S3_BUCKET:?set BACKUP_S3_BUCKET in .env}"
: "${MYSQL_ROOT_PASSWORD:?set MYSQL_ROOT_PASSWORD in .env}"
DB="${MYSQL_DATABASE:-labix}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="/var/backups/labix"
FILE="${OUT}/labix-${DB}-${STAMP}.sql.gz"
LOCAL_KEEP_DAYS="${LOCAL_KEEP_DAYS:-7}"

mkdir -p "$OUT"

echo "[backup] dumping ${DB} → ${FILE}"
docker compose -f docker-compose.prod.yml exec -T mysql \
  mysqldump --single-transaction --quick --routines --events \
  -uroot -p"${MYSQL_ROOT_PASSWORD}" "${DB}" | gzip > "${FILE}"

echo "[backup] uploading → s3://${BACKUP_S3_BUCKET}/mysql/"
aws s3 cp "${FILE}" "s3://${BACKUP_S3_BUCKET}/mysql/" --region "${AWS_REGION:-ap-south-1}"

echo "[backup] pruning local dumps older than ${LOCAL_KEEP_DAYS}d"
find "$OUT" -name 'labix-*.sql.gz' -mtime "+${LOCAL_KEEP_DAYS}" -delete

echo "[backup] done"
