import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module';
import { NumberModule } from './common/number.module';
import { AuditModule } from './audit/audit.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { TenantsModule } from './tenants/tenants.module';
import { UsersModule } from './users/users.module';
import { MasterTestsModule } from './master-tests/master-tests.module';
import { ContainersModule } from './containers/containers.module';
import { RangesModule } from './ranges/ranges.module';
import { UnitsModule } from './units/units.module';
import { PatientsModule } from './patients/patients.module';
import { InvoicesModule } from './invoices/invoices.module';
import { ReportsModule } from './reports/reports.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    NumberModule,
    AuditModule,
    NotificationsModule,
    AuthModule,
    TenantsModule,
    UsersModule,
    MasterTestsModule,
    ContainersModule,
    RangesModule,
    UnitsModule,
    PatientsModule,
    InvoicesModule,
    ReportsModule,
    AnalyticsModule,
  ],
  controllers: [HealthController],
  providers: [
    // Global auth: JWT on every route unless @Public(), then role check.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
