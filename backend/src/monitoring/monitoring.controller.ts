import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CreateSecurityEventDto } from './monitoring.dto';
import { MonitoringService } from './monitoring.service';

@ApiTags('monitoring')
@Controller('monitoring')
export class MonitoringController {
  constructor(private readonly service: MonitoringService) {}

  @Get('events')
  findAll(@Query() query: Record<string, string | undefined>) {
    return this.service.findAll(query);
  }

  @Post('events')
  create(@Body() dto: CreateSecurityEventDto) {
    return this.service.create(dto);
  }
}
