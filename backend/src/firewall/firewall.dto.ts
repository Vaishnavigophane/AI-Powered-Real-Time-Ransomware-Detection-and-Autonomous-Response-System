import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsIn, IsNumber, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';

export const REAL_FIREWALL_CONFIRMATION_PHRASE = 'APPLY WINDOWS FIREWALL RULE';

export class CreateFirewallRuleDto {
  @IsString()
  name!: string;

  @IsIn(['block', 'allow'])
  action!: 'block' | 'allow';

  @IsString()
  target!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(65535)
  port?: number;

  @IsString()
  reason!: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(10)
  @Max(604800)
  ttlSeconds?: number;

  @IsOptional()
  @IsString()
  processName?: string;

  @IsOptional()
  @IsNumber()
  pid?: number;

  @IsOptional()
  @IsString()
  incidentId?: string;

  @IsOptional()
  @IsBoolean()
  confirmRealFirewall?: boolean;

  @IsOptional()
  @IsString()
  confirmationPhrase?: string;
}

export class UpdateFirewallRuleDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsBoolean()
  confirmRealFirewall?: boolean;

  @IsOptional()
  @IsString()
  confirmationPhrase?: string;
}

export class FirewallBlockDto {
  @IsString()
  ip!: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(65535)
  port?: number;

  @IsString()
  reason!: string;

  @IsOptional()
  @IsBoolean()
  createRule?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(10)
  @Max(604800)
  ttlSeconds?: number;

  @IsOptional()
  @IsString()
  incidentId?: string;

  @IsOptional()
  @IsBoolean()
  confirmRealFirewall?: boolean;

  @IsOptional()
  @IsString()
  confirmationPhrase?: string;
}

export class ConnectionSampleDto {
  @IsString()
  ip!: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(65535)
  port?: number;

  @IsOptional()
  @IsString()
  domain?: string;

  @IsOptional()
  @IsNumber()
  count?: number;

  @IsOptional()
  @IsNumber()
  bytesOut?: number;

  @IsOptional()
  @IsBoolean()
  suspicious?: boolean;
}

export class EvaluateConnectionsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConnectionSampleDto)
  connections!: ConnectionSampleDto[];

  @IsOptional()
  @IsString()
  incidentId?: string;

  @IsOptional()
  @IsString()
  sandboxRunId?: string;
}

export class RecommendationDecisionDto {
  @IsOptional()
  @IsBoolean()
  confirmRealFirewall?: boolean;

  @IsOptional()
  @IsString()
  confirmationPhrase?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class RollbackFirewallRuleDto {
  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsBoolean()
  confirmRealFirewall?: boolean;

  @IsOptional()
  @IsString()
  confirmationPhrase?: string;
}
