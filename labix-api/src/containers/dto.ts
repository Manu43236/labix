import { IsArray, IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';

// Create/update a container. Used for global library (Super Admin) and for a
// lab's own custom containers (ADMIN). Same shape; scoping is enforced server-side.
export class UpsertContainerDto {
  @IsString() @MinLength(1) name!: string;
  @IsString() @MinLength(1) sampleType!: string;
  @IsOptional() @IsString() category?: string;
  @IsOptional() @IsString() capColour?: string;
  @IsOptional() @IsString() additive?: string;
  @IsOptional() @IsString() volume?: string;
  @IsOptional() @IsBoolean() sterile?: boolean;
  @IsOptional() @IsBoolean() active?: boolean;
}

// Lab enables/disables a container (global or own) for its own use.
export class SetTenantContainerDto {
  @IsBoolean() enabled!: boolean;
}

// Super Admin sets a test's containers (first id is the default, rest alternatives).
export class SetTestContainersDto {
  @IsArray() @IsString({ each: true }) containerIds!: string[];
}

// Lab overrides the default container for a test. null clears the override.
export class SetTestContainerOverrideDto {
  @IsOptional() @IsString() containerId?: string | null;
}

// Consolidation summary request: the selected tests/packages to draw for.
export class ContainerSummaryDto {
  @IsArray() @IsString({ each: true }) masterTestIds!: string[];
}
