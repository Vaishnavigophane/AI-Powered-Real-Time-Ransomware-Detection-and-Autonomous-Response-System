import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { RoleGroups } from '../common/enums';
import { Roles } from '../common/roles.decorator';
import { AuthorizeResponseDto, ExecuteResponseDto } from './response.dto';
import { ResponseService } from './response.service';

@ApiTags('autonomous response')
@ApiBearerAuth()
@Controller('response')
export class ResponseController {
  constructor(private readonly service: ResponseService) {}

  private actor(req: Request): string {
    const user = (req as Request & { user?: { username?: string } }).user;
    return user?.username ?? 'Admin';
  }

  @Post('execute')
  @Roles(...RoleGroups.analyst)
  execute(@Body() dto: ExecuteResponseDto) { return this.service.execute(dto); }

  @Get('actions')
  @Roles(...RoleGroups.read)
  actions() { return this.service.findAll(); }

  @Get('actions/:id')
  @Roles(...RoleGroups.read)
  action(@Param('id') id: string) { return this.service.findOne(id); }

  @Post('actions/:id/authorize')
  @Roles(...RoleGroups.admin)
  authorize(@Param('id') id: string, @Body() dto: AuthorizeResponseDto, @Req() req: Request) {
    return this.service.authorize(id, dto, this.actor(req));
  }

  @Post('actions/:id/reject')
  @Roles(...RoleGroups.admin)
  reject(@Param('id') id: string, @Body() dto: AuthorizeResponseDto, @Req() req: Request) {
    return this.service.reject(id, dto, this.actor(req));
  }
}
