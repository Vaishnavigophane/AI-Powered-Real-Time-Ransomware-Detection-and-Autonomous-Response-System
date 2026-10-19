import { IsArray, IsIn, IsNumber, IsOptional, IsString } from 'class-validator';

const severities = ['critical', 'high', 'medium', 'low', 'info'];
const statuses = ['active', 'investigating', 'contained', 'resolved', 'false_positive'];

export class CreateIncidentDto {
  @IsOptional()
  @IsString()
  incidentId?: string;

  @IsString()
  title!: string;

  @IsString()
  description!: string;

  @IsIn(severities)
  severity!: string;

  @IsIn(statuses)
  status!: string;

  @IsString()
  threatType!: string;

  @IsNumber()
  confidence!: number;

  @IsString()
  affectedHost!: string;

  @IsOptional()
  @IsString()
  affectedProcess?: string;

  @IsOptional()
  @IsString()
  affectedFile?: string;

  @IsOptional()
  @IsArray()
  networkIndicators?: string[];
}

export class UpdateIncidentDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsIn(severities)
  severity?: string;

  @IsOptional()
  @IsIn(statuses)
  status?: string;

  @IsOptional()
  @IsString()
  resolution?: string;

  @IsOptional()
  @IsArray()
  notes?: string[];
}
