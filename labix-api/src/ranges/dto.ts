import { Type } from 'class-transformer';
import { IsArray, IsEnum, IsInt, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { Gender, PregnancyCondition } from '@prisma/client';

// One reference-range row. Either parameterId or masterTestId is the target
// (set on the parent PUT, not per row). gender null = any; age bounds in years.
export class ReferenceRangeInput {
  @IsOptional() @IsEnum(Gender) gender?: Gender | null;
  @IsOptional() @IsInt() @Min(0) ageMin?: number | null;
  @IsOptional() @IsInt() @Min(0) ageMax?: number | null;
  @IsOptional() @IsEnum(PregnancyCondition) pregnancy?: PregnancyCondition;
  @IsOptional() @IsNumber() refLow?: number | null;
  @IsOptional() @IsNumber() refHigh?: number | null;
  @IsOptional() @IsNumber() criticalLow?: number | null;
  @IsOptional() @IsNumber() criticalHigh?: number | null;
  @IsOptional() @IsString() refText?: string | null;
}

// Replace the full set of ranges for one target (a parameter or a master test).
export class SetRangesDto {
  @IsOptional() @IsString() parameterId?: string;
  @IsOptional() @IsString() masterTestId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReferenceRangeInput)
  ranges!: ReferenceRangeInput[];
}
