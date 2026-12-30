import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ExecuteResponseDto } from './response.dto';
import { ResponseService } from './response.service';
import { Roles } from '../common/roles.decorator';
import { RoleGroups } from '../common/enums';

@ApiTags('autonomous response')
@Controller('response')
export class ResponseController {
  constructor(private readonly service: ResponseService) {}

  @Post('execute')
  @Roles(...RoleGroups.analyst)
  execute(@Body() dto: ExecuteResponseDto) { return this.service.execute(dto); }

  @Get('actions')
  @Roles(...RoleGroups.read)
  actions() { return this.service.findAll(); }

  @Get('actions/:id')
  @Roles(...RoleGroups.read)
  action(@Param('id') id: string) { return this.service.findOne(id); }
}
