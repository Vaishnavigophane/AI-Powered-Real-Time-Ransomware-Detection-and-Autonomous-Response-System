import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CreateFirewallRuleDto, FirewallBlockDto, UpdateFirewallRuleDto } from './firewall.dto';
import { FirewallService } from './firewall.service';
import { Roles } from '../common/roles.decorator';
import { RoleGroups } from '../common/enums';

@ApiTags('firewall')
@Controller('firewall')
export class FirewallController {
  constructor(private readonly service: FirewallService) {}

  @Get('status')
  @Roles(...RoleGroups.read)
  status() { return this.service.status(); }

  @Get('rules')
  @Roles(...RoleGroups.read)
  rules() { return this.service.rulesList(); }

  @Post('rules')
  @Roles(...RoleGroups.admin)
  createRule(@Body() dto: CreateFirewallRuleDto) { return this.service.createRule(dto); }

  @Patch('rules/:id')
  @Roles(...RoleGroups.admin)
  updateRule(@Param('id') id: string, @Body() dto: UpdateFirewallRuleDto) { return this.service.updateRule(id, dto); }

  @Delete('rules/:id')
  @Roles(...RoleGroups.admin)
  removeRule(@Param('id') id: string) { return this.service.removeRule(id); }

  @Post('block')
  @Roles(...RoleGroups.analyst)
  block(@Body() dto: FirewallBlockDto) { return this.service.block(dto); }

  @Post('unblock')
  @Roles(...RoleGroups.analyst)
  unblock(@Body() dto: FirewallBlockDto) { return this.service.unblock(dto); }

  @Get('events')
  @Roles(...RoleGroups.read)
  events() { return this.service.eventsList(); }
}
