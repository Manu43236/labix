-- Numbering standard: per-lab running number + human-facing ids for patients,
-- visits, invoices and reports. DDL only — data backfill runs separately via
-- `ts-node prisma/backfill-numbers.ts` (keeps existing rows resolvable).

-- Tenant: permanent per-lab running number (01, 02, …).
ALTER TABLE `Tenant` ADD COLUMN `labNumber` INTEGER NULL;
CREATE UNIQUE INDEX `Tenant_labNumber_key` ON `Tenant`(`labNumber`);

-- Patient: human-facing id PT-<lab>-<seq>.
ALTER TABLE `Patient` ADD COLUMN `number` VARCHAR(191) NULL;
CREATE INDEX `Patient_tenantId_number_idx` ON `Patient`(`tenantId`, `number`);

-- Invoice: report id + legacy identifiers (old numbers preserved for search/links).
ALTER TABLE `Invoice` ADD COLUMN `reportNumber` VARCHAR(191) NULL;
ALTER TABLE `Invoice` ADD COLUMN `legacyVisitNumber` VARCHAR(191) NULL;
ALTER TABLE `Invoice` ADD COLUMN `legacyNumber` VARCHAR(191) NULL;
CREATE UNIQUE INDEX `Invoice_tenantId_reportNumber_key` ON `Invoice`(`tenantId`, `reportNumber`);

-- Race-safe running sequences (per-lab per-entity, plus the global LAB sequence).
CREATE TABLE `Counter` (
    `id` VARCHAR(191) NOT NULL,
    `scope` VARCHAR(191) NOT NULL,
    `entity` VARCHAR(191) NOT NULL,
    `value` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `Counter_scope_entity_key`(`scope`, `entity`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
