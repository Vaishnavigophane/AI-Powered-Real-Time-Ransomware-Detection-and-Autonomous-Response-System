import { IsBoolean, IsIn, IsNumber, IsOptional, IsString } from 'class-validator';

export class ExecuteResponseDto {
  @IsOptional()
  @IsString()
  incidentId?: string;

  @IsIn([
    'terminate_process',
    'quarantine_file',
    'block_network',
    'isolate_network',
    'isolate_endpoint',
    'create_firewall_rule',
    'notify_user',
  ])
  actionType!:
    | 'terminate_process'
    | 'quarantine_file'
    | 'block_network'
    | 'isolate_network'
    | 'isolate_endpoint'
    | 'create_firewall_rule'
    | 'notify_user';

  @IsString()
  target!: string;

  @IsString()
  reason!: string;

  @IsOptional()
  @IsBoolean()
  requiresAuthorization?: boolean;

  @IsOptional()
  @IsNumber()
  threatScore?: number;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsString()
  firewallRecommendationId?: string;
}

export class AuthorizeResponseDto {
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
