import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsEnum, IsInt, IsISO8601, IsNumber, IsOptional, IsString, Matches, Max, Min, MinLength, ValidateNested } from 'class-validator';
import { Gender, PatientRelation, PaymentMode } from '@prisma/client';

// Collector capture metadata (all optional — barcode/GPS/photo not mandatory in pilot).
// Sent online or replayed from the offline queue; the collect endpoint is idempotent.
export class CollectDto {
  @IsOptional() @IsString() barcode?: string;
  @IsOptional() @IsISO8601() collectedAt?: string; // client capture time (offline-safe)
  @IsOptional() @IsString() sampleCondition?: string;
  @IsOptional() @IsString() remarks?: string;
  @IsOptional() @IsNumber() gpsLat?: number;
  @IsOptional() @IsNumber() gpsLng?: number;
}

// ---- New Collection (COLLECTOR one-shot: patient + visit + payment + collect) ----

// The patient for a new collection: either an existing one (id) or a new record
// (name/gender/age required when id is absent). Mobile is always 10 digits.
export class NewCollectionPatientDto {
  @IsOptional() @IsString() id?: string;
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsString() @Matches(/^[0-9]{10}$/, { message: 'mobile must be 10 digits' }) mobile!: string;
  @IsOptional() @IsEnum(Gender) gender?: Gender;
  @IsOptional() @IsInt() @Min(0) @Max(130) age?: number;
  @IsOptional() @IsEnum(PatientRelation) relation?: PatientRelation;
  @IsOptional() @IsString() address?: string;
}

export class NewCollectionItemDto {
  @IsString() masterTestId!: string;
}

export class NewCollectionPaymentDto {
  @IsInt() @Min(1) amount!: number; // paise
  @IsEnum(PaymentMode) mode!: PaymentMode;
}

// One atomic Collector capture. `idempotencyKey` is a client UUID so a retry
// (after an offline save) returns the already-created visit rather than
// duplicating it. When `collectNow` is true (default) every ordered test's
// samples are collected immediately so the visit moves to the Technician queue.
export class NewCollectionDto {
  @IsString() @MinLength(8) idempotencyKey!: string;

  @ValidateNested() @Type(() => NewCollectionPatientDto) patient!: NewCollectionPatientDto;

  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => NewCollectionItemDto)
  items!: NewCollectionItemDto[];

  @IsOptional() @IsInt() @Min(0) discount?: number;

  @IsOptional() @ValidateNested() @Type(() => NewCollectionPaymentDto) payment?: NewCollectionPaymentDto;

  @IsOptional() @IsISO8601() collectedAt?: string;
  @IsOptional() @IsString() sampleCondition?: string;
  @IsOptional() @IsString() remarks?: string;
  // Default true: collect all samples now. Set false to only create the visit
  // (leaves it in the Collection queue).
  @IsOptional() collectNow?: boolean;
}

// Collector marks one physical sample collected (per-sample, partial-safe).
export class CollectSampleDto {
  @IsOptional() @IsISO8601() collectedAt?: string; // collection time, separate from invoice/entry time
  @IsOptional() @IsString() condition?: string; // Good / Haemolysed / Insufficient / Rejected / ...
  @IsOptional() @IsString() remarks?: string;
  @IsOptional() @IsString() containerId?: string; // tube actually used (e.g. an alternative)
}

// Collect a whole consolidated container (one or more samples that share a tube).
export class CollectGroupDto {
  @IsArray() @ArrayMinSize(1) @IsString({ each: true }) sampleIds!: string[];
  @IsOptional() @IsISO8601() collectedAt?: string;
  @IsOptional() @IsString() condition?: string;
  @IsOptional() @IsString() remarks?: string;
  @IsOptional() @IsString() containerId?: string;
}

// Reject a collected sample/container, triggering recollection for its test.
export class RejectSampleDto {
  @IsString() @MinLength(2) reason!: string; // WRONG_TUBE / INSUFFICIENT / CLOTTED / HAEMOLYSED / LEAKING / OTHER
  @IsOptional() @IsString() remarks?: string;
}

// Add ad-hoc samples to a test (beyond its predefined required samples), at
// collection time or afterwards. Types are free text — e.g. BLOOD, URINE, SEMEN.
export class AddSamplesDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  sampleTypes!: string[];

  // Why a sample was added after collection (re-draw, missed, second urine …).
  @IsOptional() @IsString() reason?: string;
}

// Send a test back to Collection (sample rejected / re-draw needed).
export class SendBackDto {
  @IsString()
  @MinLength(2)
  reason!: string;
}

// One parameter's value in a multi-parameter result. Flag/range are computed
// server-side from the applicable reference range; a client-supplied flag is
// ignored (kept optional for forward-compat).
export class ResultParameterDto {
  @IsOptional() @IsString() parameterId?: string;
  @IsString() @MinLength(1) name!: string;
  @IsOptional() @IsString() value?: string;
  @IsOptional() @IsString() unit?: string;
  @IsOptional() @IsString() note?: string;
}

// Technician enters a result for one invoice item. Single-value tests send
// resultValue; multi-parameter tests send `parameters`. H/L flags and applied
// ranges are computed server-side (item 4) so result entry, verification and
// report agree. resultValue is optional when parameters are provided.
export class EnterResultDto {
  @IsOptional() @IsString() resultValue?: string;
  @IsOptional() @IsString() resultUnit?: string;
  @IsOptional() @IsString() refRange?: string;
  @IsOptional() @IsString() resultFlag?: string; // H / L / N (overridden by computed flag)
  @IsOptional() @IsString() resultNote?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ResultParameterDto)
  parameters?: ResultParameterDto[];
}
