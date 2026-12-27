-- Sample containers (hybrid master), units master, demographic reference ranges,
-- per-parameter results, and sample reject/recollect. DDL only — standard
-- container library is seeded via `prisma/seed.ts` (idempotent). Backward
-- compatible: all new columns are nullable / defaulted, existing flows untouched.

-- Patient: optional pregnancy flag (drives pregnancy-specific reference ranges).
ALTER TABLE `Patient` ADD COLUMN `pregnant` BOOLEAN NULL;

-- Sample: container link + reject/recollect capture.
ALTER TABLE `Sample` ADD COLUMN `containerId` VARCHAR(191) NULL;
ALTER TABLE `Sample` ADD COLUMN `rejectedAt` DATETIME(3) NULL;
ALTER TABLE `Sample` ADD COLUMN `rejectedById` VARCHAR(191) NULL;
ALTER TABLE `Sample` ADD COLUMN `rejectReason` VARCHAR(191) NULL;
ALTER TABLE `Sample` ADD COLUMN `rejectRemarks` TEXT NULL;
ALTER TABLE `Sample` ADD COLUMN `rejectedCount` INTEGER NOT NULL DEFAULT 0;
CREATE INDEX `Sample_containerId_idx` ON `Sample`(`containerId`);

-- Container: global standard library (tenantId NULL) + lab-custom (tenantId set).
CREATE TABLE `Container` (
  `id` VARCHAR(191) NOT NULL,
  `tenantId` VARCHAR(191) NULL,
  `name` VARCHAR(191) NOT NULL,
  `category` VARCHAR(191) NULL,
  `sampleType` VARCHAR(191) NOT NULL,
  `capColour` VARCHAR(191) NULL,
  `additive` VARCHAR(191) NULL,
  `volume` VARCHAR(191) NULL,
  `sterile` BOOLEAN NOT NULL DEFAULT false,
  `active` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `Container_tenantId_idx`(`tenantId`),
  INDEX `Container_sampleType_idx`(`sampleType`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- TenantContainer: lab enable/disable of a (global or own) container.
CREATE TABLE `TenantContainer` (
  `id` VARCHAR(191) NOT NULL,
  `tenantId` VARCHAR(191) NOT NULL,
  `containerId` VARCHAR(191) NOT NULL,
  `enabled` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `TenantContainer_tenantId_containerId_key`(`tenantId`, `containerId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- MasterTestContainer: test ↔ container mapping (global default + alternatives).
CREATE TABLE `MasterTestContainer` (
  `id` VARCHAR(191) NOT NULL,
  `masterTestId` VARCHAR(191) NOT NULL,
  `containerId` VARCHAR(191) NOT NULL,
  `isDefault` BOOLEAN NOT NULL DEFAULT false,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `MasterTestContainer_masterTestId_containerId_key`(`masterTestId`, `containerId`),
  INDEX `MasterTestContainer_masterTestId_idx`(`masterTestId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- TenantTestContainer: lab override of the default container for a test.
CREATE TABLE `TenantTestContainer` (
  `id` VARCHAR(191) NOT NULL,
  `tenantId` VARCHAR(191) NOT NULL,
  `masterTestId` VARCHAR(191) NOT NULL,
  `containerId` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `TenantTestContainer_tenantId_masterTestId_key`(`tenantId`, `masterTestId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Unit: global (tenantId NULL) + lab-own units of measurement.
CREATE TABLE `Unit` (
  `id` VARCHAR(191) NOT NULL,
  `tenantId` VARCHAR(191) NULL,
  `name` VARCHAR(191) NOT NULL,
  `active` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `Unit_tenantId_name_key`(`tenantId`, `name`),
  INDEX `Unit_active_idx`(`active`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ReferenceRange: demographic-aware ranges for a parameter or a master test.
CREATE TABLE `ReferenceRange` (
  `id` VARCHAR(191) NOT NULL,
  `parameterId` VARCHAR(191) NULL,
  `masterTestId` VARCHAR(191) NULL,
  `gender` ENUM('MALE', 'FEMALE', 'OTHER') NULL,
  `ageMin` INTEGER NULL,
  `ageMax` INTEGER NULL,
  `pregnancy` ENUM('ANY', 'PREGNANT', 'NOT_PREGNANT') NOT NULL DEFAULT 'ANY',
  `refLow` DOUBLE NULL,
  `refHigh` DOUBLE NULL,
  `criticalLow` DOUBLE NULL,
  `criticalHigh` DOUBLE NULL,
  `refText` VARCHAR(191) NULL,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `ReferenceRange_parameterId_idx`(`parameterId`),
  INDEX `ReferenceRange_masterTestId_idx`(`masterTestId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- InvoiceItemResult: per-parameter results for multi-parameter tests.
CREATE TABLE `InvoiceItemResult` (
  `id` VARCHAR(191) NOT NULL,
  `invoiceItemId` VARCHAR(191) NOT NULL,
  `parameterId` VARCHAR(191) NULL,
  `name` VARCHAR(191) NOT NULL,
  `value` VARCHAR(191) NULL,
  `unit` VARCHAR(191) NULL,
  `refRange` VARCHAR(191) NULL,
  `refLow` DOUBLE NULL,
  `refHigh` DOUBLE NULL,
  `criticalLow` DOUBLE NULL,
  `criticalHigh` DOUBLE NULL,
  `flag` VARCHAR(191) NULL,
  `note` TEXT NULL,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `InvoiceItemResult_invoiceItemId_idx`(`invoiceItemId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Foreign keys.
ALTER TABLE `Sample` ADD CONSTRAINT `Sample_containerId_fkey` FOREIGN KEY (`containerId`) REFERENCES `Container`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `Container` ADD CONSTRAINT `Container_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `Tenant`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `TenantContainer` ADD CONSTRAINT `TenantContainer_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `Tenant`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `TenantContainer` ADD CONSTRAINT `TenantContainer_containerId_fkey` FOREIGN KEY (`containerId`) REFERENCES `Container`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `MasterTestContainer` ADD CONSTRAINT `MasterTestContainer_masterTestId_fkey` FOREIGN KEY (`masterTestId`) REFERENCES `MasterTest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `MasterTestContainer` ADD CONSTRAINT `MasterTestContainer_containerId_fkey` FOREIGN KEY (`containerId`) REFERENCES `Container`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `TenantTestContainer` ADD CONSTRAINT `TenantTestContainer_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `Tenant`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `TenantTestContainer` ADD CONSTRAINT `TenantTestContainer_masterTestId_fkey` FOREIGN KEY (`masterTestId`) REFERENCES `MasterTest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `TenantTestContainer` ADD CONSTRAINT `TenantTestContainer_containerId_fkey` FOREIGN KEY (`containerId`) REFERENCES `Container`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `Unit` ADD CONSTRAINT `Unit_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `Tenant`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `ReferenceRange` ADD CONSTRAINT `ReferenceRange_parameterId_fkey` FOREIGN KEY (`parameterId`) REFERENCES `TestParameter`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `ReferenceRange` ADD CONSTRAINT `ReferenceRange_masterTestId_fkey` FOREIGN KEY (`masterTestId`) REFERENCES `MasterTest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `InvoiceItemResult` ADD CONSTRAINT `InvoiceItemResult_invoiceItemId_fkey` FOREIGN KEY (`invoiceItemId`) REFERENCES `InvoiceItem`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `InvoiceItemResult` ADD CONSTRAINT `InvoiceItemResult_parameterId_fkey` FOREIGN KEY (`parameterId`) REFERENCES `TestParameter`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
