import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsISO8601, IsNumber, IsOptional, IsString, MinLength, ValidateNested } from 'class-validator';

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
