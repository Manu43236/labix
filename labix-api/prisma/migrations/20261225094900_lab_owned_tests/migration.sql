/*
  Warnings:

  - A unique constraint covering the columns `[tenantId,name]` on the table `TestCategory` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX `MasterTest_code_key` ON `MasterTest`;

-- DropIndex
DROP INDEX `TestCategory_name_key` ON `TestCategory`;

-- AlterTable
ALTER TABLE `MasterTest` ADD COLUMN `description` TEXT NULL,
    ADD COLUMN `fastingRequired` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `preparation` TEXT NULL,
    ADD COLUMN `tatHours` INTEGER NULL,
    ADD COLUMN `tenantId` VARCHAR(191) NULL,
    ADD COLUMN `userId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `TestCategory` ADD COLUMN `tenantId` VARCHAR(191) NULL,
    ADD COLUMN `userId` VARCHAR(191) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `TestCategory_tenantId_name_key` ON `TestCategory`(`tenantId`, `name`);

-- AddForeignKey
ALTER TABLE `TestCategory` ADD CONSTRAINT `TestCategory_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `Tenant`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TestCategory` ADD CONSTRAINT `TestCategory_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MasterTest` ADD CONSTRAINT `MasterTest_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `Tenant`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MasterTest` ADD CONSTRAINT `MasterTest_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
