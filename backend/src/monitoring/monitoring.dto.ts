import { IsIn, IsObject, IsOptional, IsString } from 'class-validator';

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
