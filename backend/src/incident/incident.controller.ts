import { Controller, Get, Delete, Param, Query } from '@nestjs/common';
import { IncidentService } from './incident.service';

@Controller('incidents')
export class IncidentController {
  constructor(private readonly incidentService: IncidentService) {}

  @Get()
  getAll(@Query('limit') limit = 50, @Query('skip') skip = 0) {
    return this.incidentService.getAll(+limit, +skip);
  }

  @Get('stats')
  getStats() {
    return this.incidentService.getStats();
  }

  @Get(':id')
  getById(@Param('id') id: string) {
    return this.incidentService.getById(id);
  }

  @Delete(':id')
  delete(@Param('id') id: string) {
    return this.incidentService.deleteById(id);
  }
}
