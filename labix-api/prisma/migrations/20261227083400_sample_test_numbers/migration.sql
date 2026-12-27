-- Collection (COL) and test (TS) human-facing numbers. DDL only — data backfill
-- runs in `ts-node prisma/backfill-numbers.ts` (keeps the daily serial as legacy).

-- InvoiceItem: test id TS-<lab>-<seq>.
ALTER TABLE `InvoiceItem` ADD COLUMN `number` VARCHAR(191) NULL;
CREATE INDEX `InvoiceItem_number_idx` ON `InvoiceItem`(`number`);

-- Sample: collection id COL-<lab>-<seq> (the daily `serial` stays as legacy accession).
ALTER TABLE `Sample` ADD COLUMN `number` VARCHAR(191) NULL;
CREATE INDEX `Sample_number_idx` ON `Sample`(`number`);
