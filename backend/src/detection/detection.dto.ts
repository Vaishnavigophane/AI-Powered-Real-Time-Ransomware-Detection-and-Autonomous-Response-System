import { IsArray, IsIn, IsNumber, IsObject, IsOptional, IsString, ValidateIf } from 'class-validator';

const isKnown = (_: unknown, value: unknown) => value !== null && value !== undefined;

export class AnalyzeBehaviorDto {
  @IsString()
  host!: string;

  @IsOptional()
  @IsString()
  processName?: string;

  @ValidateIf(isKnown)
  @IsNumber()
  fileCreationRate?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
  fileModificationRate?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
  fileDeletionRate?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
  processCreationCount?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
  processTerminationCount?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
  registryOperations?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
  networkConnections?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
  dnsRequests?: number | null;

  @ValidateIf(isKnown)
  @IsNumber()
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
