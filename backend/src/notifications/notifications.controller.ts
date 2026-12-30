import { Controller, Get, Param, Patch } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { Roles } from '../common/roles.decorator';
import { RoleGroups } from '../common/enums';

@ApiTags('notifications')
@Controller('notifications')
@Roles(...RoleGroups.read)
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  @Get()
  findAll() { return this.service.findAll(); }

  @Patch(':id/read')
  markRead(@Param('id') id: string) { return this.service.markRead(id); }
}
