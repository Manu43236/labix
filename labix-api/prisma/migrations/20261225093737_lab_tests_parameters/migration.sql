-- CreateTable
CREATE TABLE `TestParameter` (
    `id` VARCHAR(191) NOT NULL,
    `masterTestId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NULL,
    `resultType` VARCHAR(191) NOT NULL DEFAULT 'NUMBER',
    `unit` VARCHAR(191) NULL,
    `refLow` DOUBLE NULL,
    `refHigh` DOUBLE NULL,
    `refText` VARCHAR(191) NULL,
    `options` TEXT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `TestParameter_masterTestId_sortOrder_idx`(`masterTestId`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `TestParameter` ADD CONSTRAINT `TestParameter_masterTestId_fkey` FOREIGN KEY (`masterTestId`) REFERENCES `MasterTest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
