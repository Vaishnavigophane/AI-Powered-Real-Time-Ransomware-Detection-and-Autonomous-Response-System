import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { RoleGroups } from '../common/enums';
import { Roles } from '../common/roles.decorator';
import {
  CreateFirewallRuleDto,
  EvaluateConnectionsDto,
  FirewallBlockDto,
  RecommendationDecisionDto,
  RollbackFirewallRuleDto,
  UpdateFirewallRuleDto,
} from './firewall.dto';
import { FirewallService } from './firewall.service';

@ApiTags('firewall')
@ApiBearerAuth()
@Controller('firewall')
export class FirewallController {
  constructor(private readonly service: FirewallService) {}

  private actor(req: Request): string {
    const user = (req as Request & { user?: { username?: string } }).user;
    return user?.username ?? 'Analyst';
  }

  @Get('status')
  @Roles(...RoleGroups.read)
  status() { return this.service.detailedStatus(); }

  @Get('rules')
  @Roles(...RoleGroups.read)
  rules() { return this.service.rulesList(); }

  @Get('blocked-ips')
  @Roles(...RoleGroups.read)
  blockedIps() { return this.service.blockedIpsList(); }

  @Get('recommendations')
  @Roles(...RoleGroups.read)
  recommendations() { return this.service.recommendationsList(); }

  @Post('evaluate-connections')
  @Roles(...RoleGroups.analyst)
  evaluateConnections(@Body() dto: EvaluateConnectionsDto) { return this.service.evaluateConnections(dto); }

  @Post('recommendations/:id/approve')
  @Roles(...RoleGroups.admin)
  approveRecommendation(@Param('id') id: string, @Body() dto: RecommendationDecisionDto, @Req() req: Request) {
    return this.service.approveRecommendation(id, dto, this.actor(req));
  }

  @Post('recommendations/:id/dismiss')
  @Roles(...RoleGroups.analyst)
  dismissRecommendation(@Param('id') id: string, @Body() dto: RecommendationDecisionDto, @Req() req: Request) {
    return this.service.dismissRecommendation(id, dto, this.actor(req));
  }

  @Post('rules')
  @Roles(...RoleGroups.admin)
  createRule(@Body() dto: CreateFirewallRuleDto, @Req() req: Request) {
    return this.service.createRule(dto, this.actor(req));
  }

  @Patch('rules/:id')
  @Roles(...RoleGroups.admin)
  updateRule(@Param('id') id: string, @Body() dto: UpdateFirewallRuleDto, @Req() req: Request) {
    return this.service.updateRule(id, dto, this.actor(req));
  }

  @Delete('rules/:id')
  @Roles(...RoleGroups.admin)
  removeRule(
    @Param('id') id: string,
    @Query('confirmRealFirewall') confirmRealFirewall?: string,
    @Query('confirmationPhrase') confirmationPhrase?: string,
    @Req() req?: Request,
  ) {
    return this.service.removeRule(
      id,
      confirmRealFirewall === 'true',
      confirmationPhrase,
      req ? this.actor(req) : 'Admin',
    );
  }

  @Post('rules/:id/rollback')
  @Roles(...RoleGroups.analyst)
  rollbackRule(@Param('id') id: string, @Body() dto: RollbackFirewallRuleDto, @Req() req: Request) {
    return this.service.rollbackRule(id, dto, this.actor(req));
  }

  @Get('rules/:id/verify')
  @Roles(...RoleGroups.read)
  verifyRule(@Param('id') id: string) {
    return this.service.verifyRule(id);
  }

  @Post('cleanup-expired')
  @Roles(...RoleGroups.analyst)
  cleanupExpired() {
    return this.service.cleanupExpiredRules();
  }

  @Post('emergency-rollback')
  @Roles(...RoleGroups.admin)
  emergencyRollback(@Body() dto: RollbackFirewallRuleDto, @Req() req: Request) {
    return this.service.emergencyRollbackSentraRules(dto, this.actor(req));
  }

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
