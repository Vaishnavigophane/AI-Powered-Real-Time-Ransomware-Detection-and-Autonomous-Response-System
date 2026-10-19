import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ExplainabilityService } from './explainability.service';

@ApiTags('explainability')
@Controller('explainability')
export class ExplainabilityController {
  constructor(private readonly service: ExplainabilityService) {}

  @Get(':incidentId')
  explain(@Param('incidentId') incidentId: string) {
    return this.service.explain(incidentId);
  }
}
