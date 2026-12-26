-- AlterTable
ALTER TABLE `MasterTest` ADD COLUMN `sampleTypes` TEXT NULL;

-- CreateTable
CREATE TABLE `Sample` (
    `id` VARCHAR(191) NOT NULL,
    `invoiceItemId` VARCHAR(191) NOT NULL,
    `sampleType` VARCHAR(191) NOT NULL,
    `serial` VARCHAR(191) NULL,
    `collected` BOOLEAN NOT NULL DEFAULT false,
    `collectedAt` DATETIME(3) NULL,
    `collectedById` VARCHAR(191) NULL,
    `condition` VARCHAR(191) NULL,
    `remarks` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Sample_invoiceItemId_idx`(`invoiceItemId`),
    INDEX `Sample_serial_idx`(`serial`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Sample` ADD CONSTRAINT `Sample_invoiceItemId_fkey` FOREIGN KEY (`invoiceItemId`) REFERENCES `InvoiceItem`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Sample` ADD CONSTRAINT `Sample_collectedById_fkey` FOREIGN KEY (`collectedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
