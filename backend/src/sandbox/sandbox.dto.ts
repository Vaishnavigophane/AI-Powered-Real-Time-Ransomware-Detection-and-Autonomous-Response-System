import { IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class RunSandboxDto {
  @IsIn(['benign_office', 'suspicious_burst', 'ransomware_encryption_sim', 'exfiltration_c2_sim'])
  scenario!: 'benign_office' | 'suspicious_burst' | 'ransomware_encryption_sim' | 'exfiltration_c2_sim';

  @IsOptional()
  @IsInt()
  @Min(3)
  @Max(60)
  fileCount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  targetName?: string;

  @IsOptional()
  @IsBoolean()
  autoRespond?: boolean;
}

export class IngestSandboxRunDto {
  @IsString()
  runId!: string;

  @IsString()
  scenario!: string;

  @IsOptional()
  @IsString()
  scenarioDescription?: string;

  @IsString()
  targetName!: string;

  @IsString()
  host!: string;

  @IsOptional()
  @IsString()
  status?: 'completed' | 'failed';

  @IsOptional()
  @IsBoolean()
  simulation?: boolean;

  @IsString()
  startedAt!: string;

  @IsString()
  completedAt!: string;

  @IsInt()
  @Min(0)
  durationMs!: number;

  @IsObject()
  summary!: Record<string, unknown>;

  @IsObject()
  features!: Record<string, unknown>;

  @IsOptional()
  networkSummary?: Array<Record<string, unknown>>;

  @IsObject()
  isolation!: Record<string, unknown>;

  @IsOptional()
  events?: Array<Record<string, unknown>>;

  @IsOptional()
  @IsBoolean()
  autoRespond?: boolean;
}
