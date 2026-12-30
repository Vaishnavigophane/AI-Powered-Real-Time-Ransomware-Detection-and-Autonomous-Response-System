import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateIncidentDto, UpdateIncidentDto } from './incidents.dto';
import { IncidentsService } from './incidents.service';
import { Roles } from '../common/roles.decorator';
import { RoleGroups } from '../common/enums';
import { IncidentQueryDto } from '../common/query.dto';

@ApiTags('incidents')
@Controller('incidents')
export class IncidentsController {
  constructor(private readonly service: IncidentsService) {}

  @Get()
  @Roles(...RoleGroups.read)
  findAll(@Query() query: IncidentQueryDto) {
    return this.service.findAll(query);
  }

  @Get(':id')
  @Roles(...RoleGroups.read)
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Roles(...RoleGroups.analyst)
  create(@Body() dto: CreateIncidentDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Roles(...RoleGroups.analyst)
  update(@Param('id') id: string, @Body() dto: UpdateIncidentDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Roles(...RoleGroups.admin)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
