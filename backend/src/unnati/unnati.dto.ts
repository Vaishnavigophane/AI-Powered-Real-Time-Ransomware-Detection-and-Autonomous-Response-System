import { IsOptional, IsString } from 'class-validator';

export class SyncReportDto {
  @IsOptional()
  @IsString()
  incidentId?: string;

  @IsOptional()
  @IsString()
  note?: string;
}
