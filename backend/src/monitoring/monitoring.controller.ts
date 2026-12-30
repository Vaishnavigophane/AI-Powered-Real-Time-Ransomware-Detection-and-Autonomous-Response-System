import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CreateSecurityEventDto } from './monitoring.dto';
import { MonitoringService } from './monitoring.service';
import { Roles } from '../common/roles.decorator';
import { RoleGroups } from '../common/enums';
import { Public } from '../common/public.decorator';
import { AgentTokenGuard } from '../common/agent-token.guard';
import { MonitoringQueryDto } from '../common/query.dto';

@ApiTags('monitoring')
@Controller('monitoring')
export class MonitoringController {
  constructor(private readonly service: MonitoringService) {}

  @Get('events')
  @Roles(...RoleGroups.read)
  findAll(@Query() query: MonitoringQueryDto) {
    return this.service.findAll(query);
  }

  @Post('events')
  @Public()
  @UseGuards(AgentTokenGuard)
  create(@Body() dto: CreateSecurityEventDto) {
    return this.service.create(dto);
  }
}
