import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CreateFirewallRuleDto, FirewallBlockDto, UpdateFirewallRuleDto } from './firewall.dto';
import { FirewallService } from './firewall.service';

@ApiTags('firewall')
@Controller('firewall')
export class FirewallController {
  constructor(private readonly service: FirewallService) {}

  @Get('status')
  status() { return this.service.status(); }

  @Get('rules')
  rules() { return this.service.rulesList(); }

  @Post('rules')
  createRule(@Body() dto: CreateFirewallRuleDto) { return this.service.createRule(dto); }

  @Patch('rules/:id')
  updateRule(@Param('id') id: string, @Body() dto: UpdateFirewallRuleDto) { return this.service.updateRule(id, dto); }

  @Delete('rules/:id')
  removeRule(@Param('id') id: string) { return this.service.removeRule(id); }

  @Post('block')
  block(@Body() dto: FirewallBlockDto) { return this.service.block(dto); }

  @Post('unblock')
  unblock(@Body() dto: FirewallBlockDto) { return this.service.unblock(dto); }

  @Get('events')
  events() { return this.service.eventsList(); }
}
