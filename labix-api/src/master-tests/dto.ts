import { Type } from "class-transformer";
import { IsArray, IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, Min, MinLength, ValidateNested } from 'class-validator';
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
  @IsOptional() @IsArray() @IsString({ each: true }) sampleTypes?: string[];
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
  @IsOptional() @IsArray() @IsString({ each: true }) sampleTypes?: string[];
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

export class TestParameterDto {
  @IsString() @MinLength(1) name!: string;
  @IsOptional() @IsString() code?: string;
  @IsOptional() @IsString() resultType?: string;
  @IsOptional() @IsString() unit?: string;
  @IsOptional() @IsNumber() refLow?: number;
  @IsOptional() @IsNumber() refHigh?: number;
  @IsOptional() @IsString() refText?: string;
  @IsOptional() @IsString() options?: string;
}

export class UpsertLabTestDto {
  @IsString() @MinLength(2) code!: string;
  @IsString() @MinLength(2) name!: string;
  @IsString() categoryId!: string;
  @IsEnum(SampleType) sampleType!: SampleType;
  @IsOptional() @IsArray() @IsString({ each: true }) sampleTypes?: string[];
  @IsOptional() @IsString() unit?: string;
  @IsOptional() @IsString() method?: string;
  @IsInt() @Min(0) basePrice!: number;
  @IsOptional() @IsInt() @Min(0) tatHours?: number;
  @IsOptional() @IsBoolean() fastingRequired?: boolean;
  @IsOptional() @IsString() preparation?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => TestParameterDto) parameters?: TestParameterDto[];
}
