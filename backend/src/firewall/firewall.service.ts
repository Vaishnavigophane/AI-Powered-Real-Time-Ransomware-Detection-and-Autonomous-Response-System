import { Inject, Injectable, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Model } from 'mongoose';
import { SecurityEventsGateway } from '../common/security-events.gateway';
import { FirewallEvent, FirewallRule } from '../schemas/firewall.schema';
import { CreateFirewallRuleDto, FirewallBlockDto, UpdateFirewallRuleDto } from './firewall.dto';
import { FIREWALL_PROVIDER, FirewallProvider, SimulationFirewallProvider } from './firewall.provider';

@Injectable()
export class FirewallService {
  private readonly provider: FirewallProvider;

  constructor(
    @InjectModel(FirewallRule.name) private readonly rules: Model<FirewallRule>,
    @InjectModel(FirewallEvent.name) private readonly events: Model<FirewallEvent>,
    private readonly config: ConfigService,
    private readonly gateway: SecurityEventsGateway,
    @Optional() @Inject(FIREWALL_PROVIDER) injectedProvider?: FirewallProvider,
  ) {
    this.provider = injectedProvider ?? new SimulationFirewallProvider();
  }

  private shortId(prefix: string) {
    return `${prefix}-${randomUUID().slice(0, 8).toUpperCase()}`;
  }

  private get simulation() {
    return this.config.get<string>('FIREWALL_SIMULATION') !== 'false';
  }

  status() {
    if (this.simulation) {
      return { enabled: true, mode: 'simulation', simulation: true };
    }
    const live = !this.provider.simulation && this.provider.mode === 'windows-defender-firewall-live';
    return {
      enabled: live,
      mode: live ? 'windows-defender-firewall-live' : 'disabled-provider-not-configured',
      simulation: false,
    };
  }

  rulesList() {
    return this.rules.find().sort({ createdAt: -1 }).lean();
  }

  async createRule(dto: CreateFirewallRuleDto) {
    const rule = await this.rules.create({
      ...dto,
      ruleId: this.shortId('FWR'),
      enabled: dto.enabled ?? true,
    });
    const event = await this.recordEvent(
      dto.target,
      0,
      dto.action === 'block' ? 'blocked' : 'allowed',
      `Rule created (${dto.name}): ${dto.reason}`,
    );
    return { rule: rule.toObject(), event };
  }

  async updateRule(id: string, dto: UpdateFirewallRuleDto) {
    const rule = await this.rules.findOneAndUpdate({ ruleId: id }, dto, { new: true }).lean();
    if (!rule) throw new NotFoundException('Firewall rule not found');
    this.gateway.emitEvent('firewall:event', {
      eventId: this.shortId('FW'),
      source: 'policy-engine',
      destination: rule.target,
      port: 0,
      action: rule.enabled && rule.action === 'block' ? 'blocked' : 'allowed',
      reason: `Rule ${rule.ruleId} ${rule.enabled ? 'enabled' : 'disabled'}`,
      simulation: this.simulation,
      timestamp: new Date().toISOString(),
    });
    return rule;
  }

  async removeRule(id: string) {
    const result = await this.rules.deleteOne({ ruleId: id });
    if (!result.deletedCount) throw new NotFoundException('Firewall rule not found');
    this.gateway.emitEvent('firewall:event', {
      eventId: this.shortId('FW'),
      source: 'policy-engine',
      destination: id,
      port: 0,
      action: 'allowed',
      reason: `Rule ${id} deleted`,
      simulation: this.simulation,
      timestamp: new Date().toISOString(),
    });
    return { deleted: true, ruleId: id };
  }

  eventsList() {
    return this.events.find().sort({ timestamp: -1 }).limit(150).lean();
  }

  async block(dto: FirewallBlockDto) {
    const port = dto.port ?? 443;
    if (!this.simulation) {
      throw new ServiceUnavailableException('No real firewall provider is configured; set FIREWALL_SIMULATION=true');
    }
    await this.provider.block(dto.ip, port, dto.reason);
    if (dto.createRule !== false && typeof this.rules?.findOne === 'function') {
      const existing = await this.rules.findOne({ target: dto.ip, action: 'block', enabled: true }).lean();
      if (!existing && typeof this.rules.create === 'function') {
        await this.rules.create({
          ruleId: this.shortId('FWR'),
          name: `Block ${dto.ip}`,
          action: 'block',
          target: dto.ip,
          enabled: true,
          reason: dto.reason,
        });
      }
    }
    return this.recordEvent(dto.ip, port, 'blocked', dto.reason);
  }

  async unblock(dto: FirewallBlockDto) {
    const port = dto.port ?? 443;
    if (!this.simulation) {
      throw new ServiceUnavailableException('No real firewall provider is configured; set FIREWALL_SIMULATION=true');
    }
    await this.provider.unblock(dto.ip, port, dto.reason);
    if (typeof this.rules?.updateMany === 'function') {
      await this.rules.updateMany({ target: dto.ip, action: 'block', enabled: true }, { enabled: false });
    }
    return this.recordEvent(dto.ip, port, 'allowed', `Unblocked: ${dto.reason}`);
  }

  private async recordEvent(destination: string, port: number, action: 'blocked' | 'allowed', reason: string) {
    if (!this.simulation) {
      throw new ServiceUnavailableException('No real firewall provider is configured; set FIREWALL_SIMULATION=true');
    }
    const event = await this.events.create({
      eventId: this.shortId('FW'),
      source: 'windows-defender-firewall-adapter',
      destination,
      port,
      action,
      reason,
      simulation: true,
      timestamp: new Date().toISOString(),
    });
    const payload = event.toObject();
    this.gateway.emitEvent('firewall:event', payload);
    return payload;
  }
}
