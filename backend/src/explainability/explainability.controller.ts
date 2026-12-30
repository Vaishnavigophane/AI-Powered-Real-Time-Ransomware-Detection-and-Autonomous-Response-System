import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ExplainabilityService } from './explainability.service';
import { Roles } from '../common/roles.decorator';
import { RoleGroups } from '../common/enums';

@ApiTags('explainability')
@Controller('explainability')
@Roles(...RoleGroups.read)
export class ExplainabilityController {
  constructor(private readonly service: ExplainabilityService) {}

  @Get(':incidentId')
  explain(@Param('incidentId') incidentId: string) {
    return this.service.explain(incidentId);
  }
}
