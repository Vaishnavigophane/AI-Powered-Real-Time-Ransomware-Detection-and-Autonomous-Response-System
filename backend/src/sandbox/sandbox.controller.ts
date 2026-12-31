import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AgentTokenGuard } from '../common/agent-token.guard';
import { RoleGroups } from '../common/enums';
import { Public } from '../common/public.decorator';
import { Roles } from '../common/roles.decorator';
import { IngestSandboxRunDto, RunSandboxDto } from './sandbox.dto';
import { SandboxService } from './sandbox.service';

@ApiTags('sandbox')
@ApiBearerAuth()
@Controller('sandbox')
export class SandboxController {
  constructor(private readonly service: SandboxService) {}

  @Get('runs')
  @Roles(...RoleGroups.read)
  runs(@Query('limit') limit?: string) {
    return this.service.listRuns(limit ? Number(limit) : 50);
  }

  @Get('runs/:runId')
  @Roles(...RoleGroups.read)
  runDetail(@Param('runId') runId: string) {
    return this.service.getRun(runId);
  }

  @Get('events')
  @Roles(...RoleGroups.read)
  events(@Query('category') category?: string, @Query('limit') limit?: string) {
    return this.service.listEvents(category, limit ? Number(limit) : 150);
  }

  @Post('run')
  @Roles(...RoleGroups.analyst)
  runScenario(@Body() dto: RunSandboxDto) {
    return this.service.runScenario(dto);
  }

  @Post('ingest')
  @Public()
  @UseGuards(AgentTokenGuard)
  ingest(@Body() dto: IngestSandboxRunDto) {
    return this.service.ingest(dto);
  }
}
