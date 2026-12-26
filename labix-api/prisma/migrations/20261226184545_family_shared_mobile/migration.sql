-- DropIndex
DROP INDEX `Patient_tenantId_mobile_key` ON `Patient`;

-- AlterTable
ALTER TABLE `Patient` ADD COLUMN `relation` ENUM('SELF', 'WIFE', 'HUSBAND', 'SON', 'DAUGHTER', 'FATHER', 'MOTHER', 'OTHER') NOT NULL DEFAULT 'SELF';

-- CreateIndex
CREATE INDEX `Patient_tenantId_mobile_idx` ON `Patient`(`tenantId`, `mobile`);
