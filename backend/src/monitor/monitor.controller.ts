import { Controller, Post, Get, Body, Query } from '@nestjs/common';
import { ArrayNotEmpty, IsArray, IsString } from 'class-validator';
import { MonitorService } from './monitor.service';

class StartDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  watch_paths: string[];
}

@Controller('monitor')
export class MonitorController {
  constructor(private readonly monitorService: MonitorService) {}

  @Post('start')
  start(@Body() body: StartDto) {
    const paths = body.watch_paths;
    return this.monitorService.startMonitoring(paths);
  }

  @Post('stop')
  stop() {
    return this.monitorService.stopMonitoring();
  }

  @Get('status')
  status() {
    return this.monitorService.getStatus();
  }

  @Get('events')
  events(@Query('limit') limit = 100) {
    return this.monitorService.getRecentEvents(+limit);
  }
}
