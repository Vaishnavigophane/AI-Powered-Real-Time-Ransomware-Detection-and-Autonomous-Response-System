import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit = 100;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  offset = 0;
}

export class DetectionQueryDto extends PaginationQueryDto {
  @IsOptional() @IsString() @MaxLength(255) host?: string;
  @IsOptional() @IsString() @MaxLength(32) severity?: string;
}

export class MonitoringQueryDto extends PaginationQueryDto {
  @IsOptional() @IsString() @MaxLength(128) eventType?: string;
  @IsOptional() @IsString() @MaxLength(32) severity?: string;
  @IsOptional() @IsString() @MaxLength(255) host?: string;
}

export class IncidentQueryDto extends PaginationQueryDto {
  @IsOptional() @IsString() @MaxLength(32) status?: string;
  @IsOptional() @IsString() @MaxLength(32) severity?: string;
  @IsOptional() @IsString() @MaxLength(255) host?: string;
}

export class LogQueryDto extends PaginationQueryDto {
  @IsOptional() @IsString() @MaxLength(32) severity?: string;
  @IsOptional() @IsString() @MaxLength(64) category?: string;
}
