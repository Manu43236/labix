-- Visit/Invoice split.
-- A row is a Visit from creation; it becomes an Invoice when its number is
-- minted on the first payment. Add visitNumber, make number nullable, backfill
-- legacy rows, and add the per-tenant unique index on visitNumber.

-- AlterTable
ALTER TABLE `Invoice` ADD COLUMN `visitNumber` VARCHAR(191) NULL;
ALTER TABLE `Invoice` MODIFY `number` VARCHAR(191) NULL;

-- Data backfill: every legacy row already has an invoice number; derive its
-- visit number from it (e.g. INV-00003 -> VIS-00003) so it stays unique per
-- tenant and the row remains findable in the new Visits view.
UPDATE `Invoice`
  SET `visitNumber` = CONCAT('VIS-', SUBSTRING(`number`, 5))
  WHERE `visitNumber` IS NULL AND `number` LIKE 'INV-%';

-- Fallback for any row whose number is not the INV- form.
UPDATE `Invoice`
  SET `visitNumber` = `number`
  WHERE `visitNumber` IS NULL AND `number` IS NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `Invoice_tenantId_visitNumber_key` ON `Invoice`(`tenantId`, `visitNumber`);
