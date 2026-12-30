import { IsBoolean, IsIn, IsNumber, IsOptional, IsString } from 'class-validator';

export class CreateFirewallRuleDto {
  @IsString()
  name!: string;

  @IsIn(['block', 'allow'])
  action!: 'block' | 'allow';

  @IsString()
  target!: string;

  @IsString()
  reason!: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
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
}

export class FirewallBlockDto {
  @IsString()
  ip!: string;

  @IsOptional()
  @IsNumber()
  port?: number;

  @IsString()
  reason!: string;

  @IsOptional()
  @IsBoolean()
  createRule?: boolean;
}
