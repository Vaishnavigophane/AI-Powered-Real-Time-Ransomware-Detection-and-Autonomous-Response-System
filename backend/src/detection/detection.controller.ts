import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AnalyzeBehaviorDto } from './detection.dto';
import { DetectionService } from './detection.service';

@ApiTags('detection')
@Controller('detection')
export class DetectionController {
  constructor(private readonly service: DetectionService) {}

  @Get()
  findAll(@Query() query: Record<string, string | undefined>) {
    return this.service.findAll(query);
  }

  @Post('analyze')
  analyze(@Body() dto: AnalyzeBehaviorDto) {
    return this.service.analyze(dto);
  }
}
