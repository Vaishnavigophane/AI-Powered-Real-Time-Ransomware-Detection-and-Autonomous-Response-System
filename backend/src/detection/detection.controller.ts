import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AnalyzeBehaviorDto, AnalyzeMlranDto } from './detection.dto';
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

  @Get('mlran/info')
  @ApiBearerAuth()
  @Roles(...RoleGroups.read)
  mlranInfo() {
    return this.service.getMlranInfo();
  }

  @Get('mlran/samples')
  @ApiBearerAuth()
  @Roles(...RoleGroups.read)
  mlranSamples() {
    return this.service.getMlranSamples();
  }

  @Get('pytorch/info')
  @ApiBearerAuth()
  @Roles(...RoleGroups.read)
  pytorchInfo() {
    return this.service.getPytorchInfo();
  }

  @Post('mlran/analyze')
  @ApiBearerAuth()
  @Roles(...RoleGroups.analyst)
  analyzeMlran(@Body() dto: AnalyzeMlranDto) {
    return this.service.analyzeMlran(dto);
  }

  @Post('analyze')
  @Public()
  @UseGuards(AgentTokenGuard)
  analyze(@Body() dto: AnalyzeBehaviorDto) {
    return this.service.analyze(dto);
  }
}
