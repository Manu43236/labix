-- AlterTable
ALTER TABLE `Invoice` ADD COLUMN `cancelReason` VARCHAR(191) NULL,
    ADD COLUMN `cancelRemarks` TEXT NULL,
    ADD COLUMN `cancelledAt` DATETIME(3) NULL,
    ADD COLUMN `cancelledById` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `InvoiceItem` ADD COLUMN `cancelReason` VARCHAR(191) NULL,
    ADD COLUMN `cancelRemarks` TEXT NULL,
    ADD COLUMN `cancelledAt` DATETIME(3) NULL,
    ADD COLUMN `cancelledById` VARCHAR(191) NULL,
    ADD COLUMN `refundAmount` INTEGER NOT NULL DEFAULT 0;

-- AddForeignKey
ALTER TABLE `Invoice` ADD CONSTRAINT `Invoice_cancelledById_fkey` FOREIGN KEY (`cancelledById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InvoiceItem` ADD CONSTRAINT `InvoiceItem_cancelledById_fkey` FOREIGN KEY (`cancelledById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
