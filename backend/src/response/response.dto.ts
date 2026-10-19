import { IsOptional, IsString } from 'class-validator';

export class ExecuteResponseDto {
  @IsOptional()
  @IsString()
  incidentId?: string;

  @IsString()
  actionType!: 'terminate_process' | 'quarantine_file' | 'block_network' | 'isolate_endpoint' | 'create_firewall_rule' | 'notify_user';

  @IsString()
  target!: string;

  @IsString()
  reason!: string;
}
