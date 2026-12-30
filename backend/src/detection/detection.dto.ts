import { IsArray, IsIn, IsNumber, IsObject, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';

const isKnown = (_: unknown, value: unknown) => value !== null && value !== undefined;

export class AnalyzeBehaviorDto {
  @IsString()
  @MaxLength(255)
  host!: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  endpointId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  processName?: string;

  @IsOptional()
  @IsString()
  featureVersion?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(86400)
  windowSeconds?: number;

  @IsOptional()
  @IsString()
  observedAt?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  fileRenameRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  fileOperationCount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  processCpuPercent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  processMemoryMb?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  networkConnectionEvents?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  networkConnectionRate?: number;

  @ValidateIf(isKnown)
  @IsNumber()
  @Min(0)
  fileCreationRate?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
  @Min(0)
  fileModificationRate?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
  @Min(0)
  fileDeletionRate?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
  @Min(0)
  processCreationCount?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
  @Min(0)
  processTerminationCount?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
  @Min(0)
  registryOperations?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
  @Min(0)
  networkConnections?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
  @Min(0)
  dnsRequests?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
  @Min(0)
  suspiciousApiCalls?: number | null;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsIn(['real', 'simulation', 'seed'])
  sourceType?: 'real' | 'simulation' | 'seed';

  @IsOptional()
  @IsArray()
  loadedModules?: string[];

  @IsOptional()
  @IsArray()
  mutexActivity?: string[];

  @IsOptional()
  @IsArray()
  commandExecution?: string[];

  @IsOptional()
  @IsObject()
  raw?: Record<string, unknown>;
}

export class AnalyzeMlranDto {
  @IsOptional()
  @IsNumber()
  sampleId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  host?: string;

  @IsOptional()
  @IsObject()
  features?: Record<string, number>;

  @IsOptional()
  @IsIn(['real', 'simulation'])
  sourceType?: 'real' | 'simulation';

  @IsOptional()
  triggerAutonomousResponse?: boolean;

  @IsOptional()
  @IsIn(['sklearn', 'pytorch'])
  engine?: 'sklearn' | 'pytorch';
}
