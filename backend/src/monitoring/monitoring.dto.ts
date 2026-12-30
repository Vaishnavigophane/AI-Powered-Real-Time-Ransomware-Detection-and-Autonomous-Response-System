import { IsArray, IsIn, IsObject, IsOptional, IsString } from 'class-validator';

export class CreateSecurityEventDto {
  @IsOptional()
  @IsString()
  eventId?: string;

  @IsString()
  eventType!: string;

  @IsOptional()
  @IsString()
  endpointId?: string;

  @IsIn(['critical', 'high', 'medium', 'low', 'info'])
  severity!: string;

  @IsString()
  host!: string;

  @IsString()
  message!: string;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsIn(['real', 'simulation', 'seed'])
  sourceType?: 'real' | 'simulation' | 'seed';

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

export class EndpointSnapshotDto {
  @IsString()
  host!: string;

  @IsString()
  endpointId!: string;

  @IsOptional()
  @IsString()
  observedAt?: string;

  @IsOptional()
  @IsArray()
  networks?: Array<Record<string, unknown>>;

  @IsOptional()
  @IsArray()
  openWindows?: Array<Record<string, unknown>>;

  @IsOptional()
  @IsArray()
  openedFiles?: Array<Record<string, unknown>>;

  @IsOptional()
  @IsArray()
  topProcesses?: Array<Record<string, unknown>>;

  @IsOptional()
  @IsArray()
  externalConnections?: Array<Record<string, unknown>>;
}
