import { IsBoolean, IsObject, IsOptional, IsString } from 'class-validator';

export class UpdateSettingsDto {
  @IsOptional()
  @IsString()
  detectionSensitivity?: string;

  @IsOptional()
  @IsBoolean()
  autoResponseEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  firewallSimulation?: boolean;

  @IsOptional()
  @IsBoolean()
  responseSimulation?: boolean;

  @IsOptional()
  @IsObject()
  notificationSettings?: Record<string, boolean>;

  @IsOptional()
  @IsObject()
  systemConfiguration?: Record<string, unknown>;
}
