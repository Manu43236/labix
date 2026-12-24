-- AlterTable
ALTER TABLE `Invoice` ADD COLUMN `scheduledAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `InvoiceItem` ADD COLUMN `barcode` VARCHAR(191) NULL,
    ADD COLUMN `collectedAt` DATETIME(3) NULL,
    ADD COLUMN `collectionRemarks` TEXT NULL,
    ADD COLUMN `gpsLat` DOUBLE NULL,
    ADD COLUMN `gpsLng` DOUBLE NULL,
    ADD COLUMN `sampleCondition` VARCHAR(191) NULL;
