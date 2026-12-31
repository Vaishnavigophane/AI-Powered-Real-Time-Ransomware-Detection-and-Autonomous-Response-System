import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RoleGroups } from '../common/enums';
import { Roles } from '../common/roles.decorator';
import { SyncReportDto } from './unnati.dto';
import { UnnatiService } from './unnati.service';

@ApiTags('unnati')
@ApiBearerAuth()
@Controller('unnati')
export class UnnatiController {
  constructor(private readonly service: UnnatiService) {}

  @Get('status')
  @Roles(...RoleGroups.read)
  status() {
    return this.service.status();
  }

  @Post('test-connection')
  @Roles(...RoleGroups.analyst)
  testConnection() {
    return this.service.testConnection();
  }

  @Post('sync-report')
  @Roles(...RoleGroups.analyst)
  syncReport(@Body() dto: SyncReportDto) {
    return this.service.syncReport(dto);
  }
}
