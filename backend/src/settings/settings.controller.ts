import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SettingsService } from './settings.service';
import { UpdateSettingsDto } from './settings.dto';
import { Roles } from '../common/roles.decorator';
import { RoleGroups } from '../common/enums';

@ApiTags('settings')
@Controller('settings')
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  @Get()
  @Roles(...RoleGroups.read)
  get() { return this.service.get(); }

  @Patch()
  @Roles(...RoleGroups.admin)
  update(@Body() dto: UpdateSettingsDto) { return this.service.update(dto); }
}
