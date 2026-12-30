import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import { Roles } from '../common/roles.decorator';
import { RoleGroups } from '../common/enums';

@ApiTags('reports')
@Controller('reports')
@Roles(...RoleGroups.read)
export class ReportsController {
  constructor(private readonly service: ReportsService) {}

  @Get()
  list() { return this.service.list(); }

  @Get(':id')
  get(@Param('id') id: string) { return this.service.get(id); }
}
