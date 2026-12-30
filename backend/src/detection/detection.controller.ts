import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AnalyzeBehaviorDto } from './detection.dto';
import { DetectionService } from './detection.service';
import { Roles } from '../common/roles.decorator';
import { RoleGroups } from '../common/enums';
import { Public } from '../common/public.decorator';
import { AgentTokenGuard } from '../common/agent-token.guard';
import { DetectionQueryDto } from '../common/query.dto';

@ApiTags('detection')
@Controller('detection')
export class DetectionController {
  constructor(private readonly service: DetectionService) {}

  @Get()
  @Roles(...RoleGroups.analyst)
  findAll(@Query() query: DetectionQueryDto) {
    return this.service.findAll(query);
  }

  @Post('analyze')
  @Public()
  @UseGuards(AgentTokenGuard)
  analyze(@Body() dto: AnalyzeBehaviorDto) {
    return this.service.analyze(dto);
  }
}
