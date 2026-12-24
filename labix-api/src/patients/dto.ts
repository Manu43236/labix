import { IsEmail, IsEnum, IsInt, IsOptional, IsString, Matches, Max, Min, MinLength } from 'class-validator';
import { Gender } from '@prisma/client';

export class CreatePatientDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsString()
  @Matches(/^[0-9]{10}$/, { message: 'mobile must be 10 digits' })
  mobile!: string;

  @IsEnum(Gender)
  gender!: Gender;

  @IsInt()
  @Min(0)
  @Max(130)
  age!: number;

  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() address?: string;
}

export class UpdatePatientDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsEnum(Gender) gender?: Gender;
  @IsOptional() @IsInt() @Min(0) @Max(130) age?: number;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() address?: string;
}
