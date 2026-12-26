import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaymentMode } from '@prisma/client';

// Fixed reason list shared by test- and invoice-level cancellation. "Other"
// expects a remark, but we don't hard-require it (front desk may be in a hurry).
export const CANCEL_REASONS = [
  'Patient request',
  'Wrong test booked',
  'Duplicate entry',
  'Patient not fasting',
  'Sample not given',
  'Other',
] as const;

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

export class CancelDto {
  @IsString()
  @IsIn(CANCEL_REASONS as unknown as string[])
  reason!: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}
