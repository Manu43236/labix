import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MinLength,
  ValidateNested,
} from 'class-validator';

// The first tenant admin (mobile + PIN). Mandatory on tenant creation.
export class TenantAdminDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsString()
  @Matches(/^[0-9]{10}$/, { message: 'admin mobile must be 10 digits' })
  mobile!: string;

  @IsString()
  @Matches(/^[0-9]{4,6}$/, { message: 'admin PIN must be 4-6 digits' })
  pin!: string;
}

export class CreateTenantDto {
  @IsString()
  @MinLength(2)
  name!: string;

  // Lab code is NOT accepted from clients — it is auto-generated server-side.
  // The global ValidationPipe (forbidNonWhitelisted) rejects any supplied `code`.

  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() city?: string;

  // Mandatory: at least one admin. Without this, tenant creation is blocked.
  @ValidateNested()
  @Type(() => TenantAdminDto)
  admin!: TenantAdminDto;
}

export class UpdateTenantDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}
