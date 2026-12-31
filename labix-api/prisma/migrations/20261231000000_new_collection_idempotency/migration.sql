-- New Collection offline idempotency: a client-generated key on Invoice so a
-- retried capture returns the existing visit instead of duplicating it.
ALTER TABLE `Invoice` ADD COLUMN `idempotencyKey` VARCHAR(191) NULL;
CREATE UNIQUE INDEX `Invoice_idempotencyKey_key` ON `Invoice`(`idempotencyKey`);
