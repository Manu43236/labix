import { IsISO8601, IsNumber, IsOptional, IsString, MinLength } from 'class-validator';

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
}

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
