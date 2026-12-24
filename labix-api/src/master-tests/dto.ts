import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { SampleType } from '@prisma/client';

export class CreateCategoryDto {
  @IsString()
  @MinLength(2)
  name!: string;
}

export class CreateMasterTestDto {
  @IsString() @MinLength(2) code!: string;
  @IsString() @MinLength(2) name!: string;
  @IsString() categoryId!: string;
  @IsOptional() @IsEnum(SampleType) sampleType?: SampleType;
  @IsOptional() @IsString() unit?: string;
  @IsOptional() refRangeLow?: number;
  @IsOptional() refRangeHigh?: number;
  @IsOptional() @IsString() refRangeText?: string;
  @IsOptional() @IsString() method?: string;
  @IsInt() @Min(0) basePrice!: number; // paise
}

export class UpdateMasterTestDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() categoryId?: string;
  @IsOptional() @IsEnum(SampleType) sampleType?: SampleType;
  @IsOptional() @IsString() unit?: string;
  @IsOptional() refRangeLow?: number;
  @IsOptional() refRangeHigh?: number;
  @IsOptional() @IsString() refRangeText?: string;
  @IsOptional() @IsString() method?: string;
  @IsOptional() @IsInt() @Min(0) basePrice?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}

// Tenant toggles a master test on/off and sets its own price.
export class SetTenantTestDto {
  @IsBoolean() enabled!: boolean;
  @IsInt() @Min(0) price!: number; // paise
}
