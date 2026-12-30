import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SecurityEventsGateway } from '../common/security-events.gateway';
import { FirewallEvent, FirewallRule } from '../schemas/firewall.schema';
import { CreateFirewallRuleDto, FirewallBlockDto, UpdateFirewallRuleDto } from './firewall.dto';

@Injectable()
export class FirewallService {
  constructor(
    @InjectModel(FirewallRule.name) private readonly rules: Model<FirewallRule>,
    @InjectModel(FirewallEvent.name) private readonly events: Model<FirewallEvent>,
    private readonly config: ConfigService,
    private readonly gateway: SecurityEventsGateway,
  ) {}

  private get simulation() {
    return this.config.get<string>('FIREWALL_SIMULATION') !== 'false';
  }

  status() {
    return {
      enabled: this.simulation,
      mode: this.simulation ? 'simulation' : 'disabled-provider-not-configured',
      simulation: this.simulation,
    };
  }

  rulesList() {
    return this.rules.find().sort({ createdAt: -1 }).lean();
  }

  createRule(dto: CreateFirewallRuleDto) {
    return this.rules.create({ ...dto, ruleId: `FWR-${Date.now()}`, enabled: dto.enabled ?? true });
  }

  async updateRule(id: string, dto: UpdateFirewallRuleDto) {
    const rule = await this.rules.findOneAndUpdate({ ruleId: id }, dto, { new: true }).lean();
    if (!rule) throw new NotFoundException('Firewall rule not found');
    return rule;
  }

  async removeRule(id: string) {
    const result = await this.rules.deleteOne({ ruleId: id });
    if (!result.deletedCount) throw new NotFoundException('Firewall rule not found');
    return { deleted: true, ruleId: id };
  }

  eventsList() {
    return this.events.find().sort({ timestamp: -1 }).limit(100).lean();
  }

  block(dto: FirewallBlockDto) {
    return this.record(dto.ip, dto.port ?? 443, 'blocked', dto.reason);
  }

  unblock(dto: FirewallBlockDto) {
    return this.record(dto.ip, dto.port ?? 443, 'allowed', `Unblocked: ${dto.reason}`);
  }

  private async record(destination: string, port: number, action: 'blocked' | 'allowed', reason: string) {
    if (!this.simulation) {
      throw new ServiceUnavailableException('No real firewall provider is configured; set FIREWALL_SIMULATION=true');
    }
    const event = await this.events.create({
      eventId: `FW-${Date.now()}`,
      source: 'local-endpoint',
      destination,
      port,
      action,
      reason,
      simulation: true,
      timestamp: new Date().toISOString(),
    });
    this.gateway.emitEvent('firewall:event', event.toObject());
    return event;
  }
}
