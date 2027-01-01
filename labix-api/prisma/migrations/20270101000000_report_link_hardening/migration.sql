-- Report link hardening: hashed-at-rest, expiring, revocable shareable tokens.
-- The legacy plaintext `Invoice.reportToken` column is intentionally KEPT so
-- already-issued /r/<token> links keep resolving (legacy links have no expiry /
-- revoke). New sends store only the SHA-256 hash of the raw token in
-- `reportTokenHash`; the raw value lives only in the shared URL.
--
-- Additive + non-destructive (nullable columns + a unique index on a nullable
-- column). Applied automatically on deploy by docker-entrypoint.sh
-- (`prisma migrate deploy`) before the API starts serving.
ALTER TABLE `Invoice` ADD COLUMN `reportTokenHash` VARCHAR(191) NULL;
ALTER TABLE `Invoice` ADD COLUMN `reportTokenExpiresAt` DATETIME(3) NULL;
ALTER TABLE `Invoice` ADD COLUMN `reportTokenRevokedAt` DATETIME(3) NULL;
CREATE UNIQUE INDEX `Invoice_reportTokenHash_key` ON `Invoice`(`reportTokenHash`);
