import { IsOptional, IsString, MinLength } from 'class-validator';

// Technician enters a result for one invoice item.
export class EnterResultDto {
  @IsString()
  @MinLength(1)
  resultValue!: string;

  @IsOptional() @IsString() resultUnit?: string;
  @IsOptional() @IsString() refRange?: string;
  @IsOptional() @IsString() resultFlag?: string; // H / L / N
  @IsOptional() @IsString() resultNote?: string;
}
