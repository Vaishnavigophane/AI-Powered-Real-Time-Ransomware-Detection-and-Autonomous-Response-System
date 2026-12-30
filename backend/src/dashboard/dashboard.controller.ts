import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DashboardService } from './dashboard.service';
import { Roles } from '../common/roles.decorator';
import { RoleGroups } from '../common/enums';

@ApiTags('dashboard')
@Controller('dashboard')
@Roles(...RoleGroups.read)
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get('summary')
  summary() {
    return this.service.summary();
  }

  @Get('threat-statistics')
  threatStatistics() {
    return this.service.threatStatistics();
  }

  @Get('recent-incidents')
  recentIncidents() {
    return this.service.recentIncidents();
  }

  @Get('severity-distribution')
  severityDistribution() {
    return this.service.severityDistribution();
  }

  @Get('recent-events')
  recentEvents() {
    return this.service.recentEvents();
  }

  @Get('system-status')
  systemStatus() {
    return this.service.systemStatus();
  }

  @Get('response-statistics')
  responseStatistics() {
    return this.service.responseStatistics();
  }
}
