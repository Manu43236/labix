import { IsBoolean, IsEnum, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { Role } from '@prisma/client';

// Tenant-staff roles only (Super Admin is never created here).
const STAFF_ROLES: Role[] = [
  Role.ADMIN,
  Role.MANAGER,
  Role.RECEPTIONIST,
  Role.COLLECTOR,
  Role.TECHNICIAN,
  Role.PATHOLOGIST,
];

export class CreateUserDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsEnum(Role)
  @Matches(/.*/) // enum check below via custom message not needed; service validates staff role
  role!: Role;

  @IsString()
  @Matches(/^[0-9]{10}$/, { message: 'mobile must be 10 digits' })
  mobile!: string;

  @IsString()
  @Matches(/^[0-9]{4}$/, { message: 'PIN must be exactly 4 digits' })
  pin!: string;
}

export class UpdateUserDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsEnum(Role) role?: Role;
  @IsOptional() @IsString() @Matches(/^[0-9]{4}$/, { message: 'PIN must be exactly 4 digits' }) pin?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

export const ALLOWED_STAFF_ROLES = STAFF_ROLES;
