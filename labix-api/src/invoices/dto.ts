import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaymentMode } from '@prisma/client';

export class InvoiceItemInput {
  @IsString()
  masterTestId!: string;
}

export class CreateInvoiceDto {
  @IsString()
  patientId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InvoiceItemInput)
  items!: InvoiceItemInput[];

  @IsOptional()
  @IsInt()
  @Min(0)
  discount?: number; // paise
}

export class AddPaymentDto {
  @IsInt()
  @Min(1)
  amount!: number; // paise

  @IsEnum(PaymentMode)
  mode!: PaymentMode;

  @IsOptional()
  @IsString()
  reference?: string;
}
