import { Controller, Post, Get, Body, Query } from '@nestjs/common';
import { DetectionService } from './detection.service';
import { IsArray, IsNotEmpty } from 'class-validator';

class AnalyzeDto {
  @IsArray()
  events: any[];
}

@Controller('detection')
export class DetectionController {
  constructor(private readonly detectionService: DetectionService) {}

  @Post('analyze')
  async analyzeEvents(@Body() body: AnalyzeDto) {
    return this.detectionService.analyzeEvents(body.events);
  }

  @Get('status')
  async getStatus() {
    return this.detectionService.getStatus();
  }

  @Get('incidents')
  async getIncidents(
    @Query('limit') limit = 50,
    @Query('skip') skip = 0,
  ) {
    const incidents = await this.detectionService.getIncidents(+limit, +skip);
    return { incidents };
  }

  @Get('stats')
  async getStats() {
    return this.detectionService.getStats();
  }
}
