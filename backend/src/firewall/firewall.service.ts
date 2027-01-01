import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Model } from 'mongoose';
import { SecurityEventsGateway } from '../common/security-events.gateway';
import { PythonAiService } from '../python-ai/python-ai.service';
import { FirewallRecommendation } from '../schemas/firewall-recommendation.schema';
import { FirewallEvent, FirewallRule } from '../schemas/firewall.schema';
import { SystemLog } from '../schemas/system-log.schema';
import {
  CreateFirewallRuleDto,
  EvaluateConnectionsDto,
  FirewallBlockDto,
  REAL_FIREWALL_CONFIRMATION_PHRASE,
  RecommendationDecisionDto,
  RollbackFirewallRuleDto,
  UpdateFirewallRuleDto,
} from './firewall.dto';
import { FIREWALL_PROVIDER, FirewallProvider, SimulationFirewallProvider, isProtectedOrReservedIp } from './firewall.provider';

const TRUSTED_TARGETS = new Set(['127.0.0.1', '::1', 'localhost']);

@Injectable()
export class FirewallService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FirewallService.name);
  private readonly provider: FirewallProvider;
  private cleanupTimer?: NodeJS.Timeout;

  constructor(
    @InjectModel(FirewallRule.name) private readonly rules: Model<FirewallRule>,
    @InjectModel(FirewallEvent.name) private readonly events: Model<FirewallEvent>,
    private readonly config: ConfigService,
    private readonly gateway: SecurityEventsGateway,
    @Optional() @Inject(FIREWALL_PROVIDER) injectedProvider?: FirewallProvider,
    @Optional() @InjectModel(FirewallRecommendation.name) private readonly recommendations?: Model<FirewallRecommendation>,
    @Optional() @InjectModel(SystemLog.name) private readonly logs?: Model<SystemLog>,
    @Optional() private readonly ai?: PythonAiService,
  ) {
    this.provider = injectedProvider ?? new SimulationFirewallProvider();
  }

  onModuleInit() {
    this.cleanupTimer = setInterval(() => {
      void this.cleanupExpiredRules().catch((err) => {
        this.logger.warn(`Expired firewall rule cleanup error: ${(err as Error).message}`);
      });
    }, 30_000);
    if (this.cleanupTimer.unref) this.cleanupTimer.unref();
  }

  onModuleDestroy() {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
  }

  private assertNotTrustedTarget(target: string) {
    if (TRUSTED_TARGETS.has(target.trim().toLowerCase())) {
      throw new ForbiddenException(`Refusing to block trusted loopback target: ${target}`);
    }
    // In live Windows Defender Firewall mode, never block private LAN, multicast, broadcast, or RFC 5737 reserved ranges automatically.
    if (!this.simulation) {
      const check = isProtectedOrReservedIp(target);
      if (check.protected) {
        throw new ForbiddenException(`Refusing to apply live firewall block on protected/reserved address ${target} (${check.reason})`);
      }
    }
  }

  private shortId(prefix: string) {
    return `${prefix}-${randomUUID().slice(0, 8).toUpperCase()}`;
  }

  private get simulation() {
    return this.config.get<string>('FIREWALL_SIMULATION') !== 'false';
  }

  private get liveAuthorizedByEnv() {
    return !this.simulation && !this.provider.simulation && this.provider.mode === 'windows-defender-firewall-live';
  }

  private assertLiveProviderAndConfirmation(confirmRealFirewall?: boolean, confirmationPhrase?: string) {
    if (this.simulation) return;
    if (!this.liveAuthorizedByEnv) {
      throw new ServiceUnavailableException('No real firewall provider is configured; set FIREWALL_SIMULATION=true');
    }
    if (!confirmRealFirewall || confirmationPhrase !== REAL_FIREWALL_CONFIRMATION_PHRASE) {
      throw new ForbiddenException(
        `Real Windows Defender Firewall changes require confirmRealFirewall=true and confirmationPhrase="${REAL_FIREWALL_CONFIRMATION_PHRASE}".`,
      );
    }
  }

  private async logAudit(severity: string, message: string, metadata: Record<string, unknown>) {
    if (!this.logs || typeof this.logs.create !== 'function') return;
    await this.logs.create({
      category: 'firewall',
      severity,
      message,
      metadata,
      timestamp: new Date().toISOString(),
    });
  }

  status() {
    if (this.simulation) {
      return { enabled: true, mode: 'simulation', simulation: true };
    }
    const live = this.liveAuthorizedByEnv;
    return {
      enabled: live,
      mode: live ? 'windows-defender-firewall-live' : 'disabled-provider-not-configured',
      simulation: false,
    };
  }

  async detailedStatus() {
    const base = this.status();
    const isAdministrator = await this.provider.isAdministrator();
    const [activeBlockRules, totalRules, blockedEvents, allowedEvents, pendingRecommendations] = await Promise.all([
      typeof this.rules?.countDocuments === 'function' ? this.rules.countDocuments({ action: 'block', enabled: true }) : 0,
      typeof this.rules?.countDocuments === 'function' ? this.rules.countDocuments() : 0,
      typeof this.events?.countDocuments === 'function' ? this.events.countDocuments({ action: 'blocked' }) : 0,
      typeof this.events?.countDocuments === 'function' ? this.events.countDocuments({ action: 'allowed' }) : 0,
      this.recommendations && typeof this.recommendations.countDocuments === 'function'
        ? this.recommendations.countDocuments({ status: 'pending' })
        : 0,
    ]);
    return {
      ...base,
      providerApi: this.provider.apiName,
      platform: process.platform,
      isWindows: process.platform === 'win32',
      isAdministrator,
      enableRealEnv: this.config.get<string>('FIREWALL_ENABLE_REAL') === 'true',
      confirmationRequired: !this.simulation,
      confirmationPhrase: REAL_FIREWALL_CONFIRMATION_PHRASE,
      activeBlockRules,
      totalRules,
      blockedEvents,
      allowedEvents,
      pendingRecommendations,
      timestamp: new Date().toISOString(),
    };
  }

  rulesList() {
    return this.rules.find().sort({ createdAt: -1 }).lean();
  }

  async blockedIpsList() {
    const activeRules = await this.rules.find({ action: 'block', enabled: true }).sort({ createdAt: -1 }).lean();
    const blockedEvents = await this.events.find({ action: 'blocked' }).sort({ timestamp: -1 }).limit(300).lean();
    const byIp = new Map<string, {
      ip: string;
      ruleId?: string;
      ruleName?: string;
      port: number;
      reason: string;
      blockedCount: number;
      lastSeen: string;
      simulation: boolean;
      status: 'active_rule' | 'historical_block';
    }>();

    for (const rule of activeRules) {
      const rawTs = (rule as unknown as { updatedAt?: Date | string; createdAt?: Date | string }).updatedAt
        ?? (rule as unknown as { createdAt?: Date | string }).createdAt
        ?? new Date();
      const lastSeen = rawTs instanceof Date ? rawTs.toISOString() : String(rawTs);
      byIp.set(rule.target, {
        ip: rule.target,
        ruleId: rule.ruleId,
        ruleName: rule.name,
        port: 443,
        reason: rule.reason,
        blockedCount: 0,
        lastSeen,
        simulation: this.simulation,
        status: 'active_rule',
      });
    }

    for (const evt of blockedEvents) {
      const existing = byIp.get(evt.destination);
      if (existing) {
        existing.blockedCount += 1;
        existing.port = evt.port || existing.port;
        if (evt.timestamp > existing.lastSeen) existing.lastSeen = evt.timestamp;
      } else {
        byIp.set(evt.destination, {
          ip: evt.destination,
          port: evt.port,
          reason: evt.reason,
          blockedCount: 1,
          lastSeen: evt.timestamp,
          simulation: evt.simulation,
          status: 'historical_block',
        });
      }
    }

    return Array.from(byIp.values()).sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
  }

  recommendationsList() {
    if (!this.recommendations) return [];
    return this.recommendations.find().sort({ createdAtIso: -1 }).limit(150).lean();
  }

  async createRecommendation(input: {
    ip: string;
    port: number;
    domain?: string;
    threatScore: number;
    severity: string;
    reason: string;
    recommendedRuleName: string;
    incidentId?: string;
    sandboxRunId?: string;
  }) {
    if (!this.recommendations) return null;
    const rec = await this.recommendations.create({
      recommendationId: this.shortId('FWRQ'),
      ip: input.ip,
      port: input.port || 443,
      domain: input.domain,
      threatScore: input.threatScore,
      severity: input.severity,
      reason: input.reason,
      recommendedRuleName: input.recommendedRuleName,
      status: 'pending',
      requiresAuthorizationForRealFirewall: true,
      incidentId: input.incidentId,
      sandboxRunId: input.sandboxRunId,
      createdAtIso: new Date().toISOString(),
    });
    const obj = rec.toObject();
    this.gateway.emitEvent('firewall:recommendation', obj);
    await this.logAudit(input.severity, `Firewall block recommended for ${input.ip}:${input.port}`, {
      recommendationId: obj.recommendationId,
      threatScore: input.threatScore,
      incidentId: input.incidentId,
      sandboxRunId: input.sandboxRunId,
    });
    return obj;
  }

  async evaluateConnections(dto: EvaluateConnectionsDto) {
    if (!this.ai) {
      throw new ServiceUnavailableException('Python AI service is not wired for network evaluation');
    }
    const result = await this.ai.evaluateNetwork(dto.connections as unknown as Array<Record<string, unknown>>);
    const createdRecommendations: Array<Record<string, unknown>> = [];
    for (const rec of result.recommendations) {
      const saved = await this.createRecommendation({
        ...rec,
        incidentId: dto.incidentId,
        sandboxRunId: dto.sandboxRunId,
      });
      if (saved) createdRecommendations.push(saved as unknown as Record<string, unknown>);
    }
    return {
      ...result,
      createdRecommendations,
    };
  }

  async approveRecommendation(id: string, dto: RecommendationDecisionDto, actor = 'Analyst') {
    if (!this.recommendations) throw new ServiceUnavailableException('Recommendations store unavailable');
    const rec = await this.recommendations.findOne({ recommendationId: id }).lean();
    if (!rec) throw new NotFoundException('Firewall recommendation not found');

    const blockEvent = await this.block({
      ip: rec.ip,
      port: rec.port,
      reason: `Approved recommendation ${rec.recommendationId}: ${rec.reason}${dto.note ? ` (${dto.note})` : ''}`,
      createRule: true,
      incidentId: rec.incidentId,
      confirmRealFirewall: dto.confirmRealFirewall,
      confirmationPhrase: dto.confirmationPhrase,
    });

    const succeeded = blockEvent.action !== 'failed';
    const newStatus = succeeded
      ? (this.simulation ? 'approved_simulated' : 'approved_live')
      : 'failed';
    const updated = await this.recommendations.findOneAndUpdate(
      { recommendationId: id },
      { status: newStatus, decidedBy: actor, decidedAt: new Date().toISOString() },
      { new: true },
    ).lean();
    this.gateway.emitEvent('firewall:recommendation', updated);
    await this.logAudit(succeeded ? 'medium' : 'critical', `Recommendation ${id} approved by ${actor} (${newStatus})`, {
      recommendationId: id,
      incidentId: rec.incidentId,
      ip: rec.ip,
      port: rec.port,
      simulation: this.simulation,
      succeeded,
    });
    return { recommendation: updated, event: blockEvent };
  }

  async dismissRecommendation(id: string, dto: RecommendationDecisionDto, actor = 'Analyst') {
    if (!this.recommendations) throw new ServiceUnavailableException('Recommendations store unavailable');
    const updated = await this.recommendations.findOneAndUpdate(
      { recommendationId: id },
      { status: 'dismissed', decidedBy: actor, decidedAt: new Date().toISOString() },
      { new: true },
    ).lean();
    if (!updated) throw new NotFoundException('Firewall recommendation not found');
    this.gateway.emitEvent('firewall:recommendation', updated);
    await this.logAudit('info', `Recommendation ${id} dismissed by ${actor}${dto.note ? `: ${dto.note}` : ''}`, {
      recommendationId: id,
    });
    return updated;
  }

  async createRule(dto: CreateFirewallRuleDto, actor = 'Admin') {
    this.assertLiveProviderAndConfirmation(dto.confirmRealFirewall, dto.confirmationPhrase);
    if (dto.action === 'block') this.assertNotTrustedTarget(dto.target);
    const port = dto.port ?? 443;
    const execution = dto.action === 'block'
      ? await this.provider.block(dto.target, port, dto.reason, dto.name.replace(/\s+/g, '_'))
      : await this.provider.allow(dto.target, port, dto.reason, dto.name.replace(/\s+/g, '_'));

    const ttlSeconds = dto.ttlSeconds;
    const expiresAt = ttlSeconds ? new Date(Date.now() + ttlSeconds * 1000).toISOString() : undefined;
    const enforcementStatus = execution.applied
      ? (execution.simulation ? 'verified_simulated' : 'verified_live')
      : 'failed';

    const rule = await this.rules.create({
      ruleId: this.shortId('FWR'),
      name: dto.name,
      action: dto.action,
      target: dto.target,
      port,
      reason: dto.reason,
      enabled: execution.applied ? (dto.enabled ?? true) : false,
      ttlSeconds,
      expiresAt,
      enforcementStatus,
      processName: dto.processName,
      pid: dto.pid,
      incidentId: dto.incidentId,
    });
    const eventAction: 'blocked' | 'allowed' | 'failed' = !execution.applied
      ? 'failed'
      : dto.action === 'block' ? 'blocked' : 'allowed';
    const event = await this.recordEvent(
      dto.target,
      port,
      eventAction,
      execution.applied
        ? `Rule created (${dto.name}) by ${actor}: ${dto.reason}`
        : `Rule creation FAILED (${dto.name}): ${execution.detail}`,
      execution.simulation,
      dto.incidentId,
    );
    await this.logAudit(execution.applied ? 'info' : 'critical', `Firewall rule ${rule.ruleId} ${execution.applied ? 'created' : 'failed'} by ${actor}`, {
      ruleId: rule.ruleId,
      incidentId: dto.incidentId,
      target: dto.target,
      action: dto.action,
      applied: execution.applied,
      detail: execution.detail,
      simulation: execution.simulation,
    });
    return { rule: rule.toObject(), event, execution };
  }

  async updateRule(id: string, dto: UpdateFirewallRuleDto, actor = 'Admin') {
    this.assertLiveProviderAndConfirmation(dto.confirmRealFirewall, dto.confirmationPhrase);
    const existing = await this.rules.findOne({ ruleId: id }).lean();
    if (!existing) throw new NotFoundException('Firewall rule not found');

    if (typeof dto.enabled === 'boolean' && dto.enabled !== existing.enabled) {
      if (dto.enabled && existing.action === 'block') {
        this.assertNotTrustedTarget(existing.target);
        const execResult = await this.provider.block(existing.target, existing.port ?? 443, dto.reason ?? existing.reason, existing.name.replace(/\s+/g, '_'));
        if (!execResult.applied) {
          await this.recordEvent(existing.target, existing.port ?? 443, 'failed', `Rule enable FAILED (${id}): ${execResult.detail}`, execResult.simulation, existing.incidentId);
          await this.logAudit('critical', `Firewall rule ${id} enable failed by ${actor}`, { ruleId: id, incidentId: existing.incidentId, detail: execResult.detail });
          throw new ServiceUnavailableException(`Failed to verify Windows Defender Firewall rule ${id}: ${execResult.detail}`);
        }
      } else if (!dto.enabled && existing.action === 'block') {
        const execResult = await this.provider.unblock(existing.target, existing.port ?? 443, dto.reason ?? `Disabled rule ${id}`, existing.name.replace(/\s+/g, '_'));
        if (!execResult.applied) {
          await this.recordEvent(existing.target, existing.port ?? 443, 'failed', `Rule disable FAILED (${id}): ${execResult.detail}`, execResult.simulation, existing.incidentId);
          await this.logAudit('critical', `Firewall rule ${id} disable failed by ${actor}`, { ruleId: id, incidentId: existing.incidentId, detail: execResult.detail });
          throw new ServiceUnavailableException(`Failed to verify removal of Windows Defender Firewall rule ${id}: ${execResult.detail}`);
        }
      }
    }

    const rule = await this.rules.findOneAndUpdate(
      { ruleId: id },
      { name: dto.name ?? existing.name, enabled: dto.enabled ?? existing.enabled, reason: dto.reason ?? existing.reason },
      { new: true },
    ).lean();
    if (!rule) throw new NotFoundException('Firewall rule not found');
    this.gateway.emitEvent('firewall:event', {
      eventId: this.shortId('FW'),
      source: 'policy-engine',
      destination: rule.target,
      port: 0,
      action: rule.enabled && rule.action === 'block' ? 'blocked' : 'allowed',
      reason: `Rule ${rule.ruleId} ${rule.enabled ? 'enabled' : 'disabled'} by ${actor}`,
      simulation: this.simulation,
      timestamp: new Date().toISOString(),
    });
    await this.logAudit('info', `Firewall rule ${id} updated by ${actor}`, { ruleId: id, enabled: rule.enabled, simulation: this.simulation });
    return rule;
  }

  async removeRule(id: string, confirmRealFirewall?: boolean, confirmationPhrase?: string, actor = 'Admin') {
    this.assertLiveProviderAndConfirmation(confirmRealFirewall, confirmationPhrase);
    const existing = await this.rules.findOne({ ruleId: id }).lean();
    if (!existing) throw new NotFoundException('Firewall rule not found');
    if (existing.enabled && existing.action === 'block') {
      await this.provider.unblock(existing.target, 443, `Deleted rule ${id}`, existing.name.replace(/\s+/g, '_'));
    }
    await this.rules.deleteOne({ ruleId: id });
    this.gateway.emitEvent('firewall:event', {
      eventId: this.shortId('FW'),
      source: 'policy-engine',
      destination: existing.target,
      port: 0,
      action: 'allowed',
      reason: `Rule ${id} deleted by ${actor}`,
      simulation: this.simulation,
      timestamp: new Date().toISOString(),
    });
    await this.logAudit('info', `Firewall rule ${id} deleted by ${actor}`, { ruleId: id, target: existing.target, simulation: this.simulation });
    return { deleted: true, ruleId: id };
  }

  eventsList() {
    return this.events.find().sort({ timestamp: -1 }).limit(150).lean();
  }

  async block(dto: FirewallBlockDto) {
    const port = dto.port ?? 443;
    this.assertLiveProviderAndConfirmation(dto.confirmRealFirewall, dto.confirmationPhrase);
    this.assertNotTrustedTarget(dto.ip);
    const execution = await this.provider.block(dto.ip, port, dto.reason);
    const ttlSeconds = dto.ttlSeconds;
    const expiresAt = ttlSeconds ? new Date(Date.now() + ttlSeconds * 1000).toISOString() : undefined;
    const enforcementStatus = execution.applied
      ? (execution.simulation ? 'verified_simulated' : 'verified_live')
      : 'failed';
    if (dto.createRule !== false && typeof this.rules?.findOne === 'function') {
      const existing = await this.rules.findOne({ target: dto.ip, action: 'block', enabled: true }).lean();
      if (!existing && typeof this.rules.create === 'function') {
        await this.rules.create({
          ruleId: this.shortId('FWR'),
          name: `Block ${dto.ip}`,
          action: 'block',
          target: dto.ip,
          port,
          enabled: execution.applied,
          reason: dto.reason,
          ttlSeconds,
          expiresAt,
          enforcementStatus,
          incidentId: dto.incidentId,
        });
      }
    }
    await this.logAudit(
      execution.applied ? 'high' : 'critical',
      execution.applied ? `Firewall block applied for ${dto.ip}:${port}` : `Firewall block FAILED for ${dto.ip}:${port}: ${execution.detail}`,
      {
        ip: dto.ip,
        port,
        reason: dto.reason,
        incidentId: dto.incidentId,
        applied: execution.applied,
        detail: execution.detail,
        simulation: execution.simulation,
        provider: execution.provider,
      },
    );
    return this.recordEvent(
      dto.ip,
      port,
      execution.applied ? 'blocked' : 'failed',
      execution.applied ? dto.reason : `Block FAILED: ${execution.detail}`,
      execution.simulation,
      dto.incidentId,
    );
  }

  async unblock(dto: FirewallBlockDto) {
    const port = dto.port ?? 443;
    this.assertLiveProviderAndConfirmation(dto.confirmRealFirewall, dto.confirmationPhrase);
    const execution = await this.provider.unblock(dto.ip, port, dto.reason);
    if (execution.applied && typeof this.rules?.updateMany === 'function') {
      await this.rules.updateMany({ target: dto.ip, action: 'block', enabled: true }, { enabled: false });
    }
    await this.logAudit(
      execution.applied ? 'info' : 'critical',
      execution.applied ? `Firewall unblock applied for ${dto.ip}:${port}` : `Firewall unblock FAILED for ${dto.ip}:${port}: ${execution.detail}`,
      {
        ip: dto.ip,
        port,
        reason: dto.reason,
        incidentId: dto.incidentId,
        applied: execution.applied,
        detail: execution.detail,
        simulation: execution.simulation,
      },
    );
    return this.recordEvent(
      dto.ip,
      port,
      execution.applied ? 'allowed' : 'failed',
      execution.applied ? `Unblocked: ${dto.reason}` : `Unblock FAILED: ${execution.detail}`,
      execution.simulation,
      dto.incidentId,
    );
  }

  async rollbackRule(id: string, dto: RollbackFirewallRuleDto = {}, actor = 'Admin') {
    this.assertLiveProviderAndConfirmation(dto.confirmRealFirewall, dto.confirmationPhrase);
    const existing = await this.rules.findOne({ ruleId: id }).lean();
    if (!existing) throw new NotFoundException('Firewall rule not found');
    const port = existing.port ?? 443;
    const rollbackReason = dto.reason?.trim() || `Manual rollback by ${actor}`;
    if (existing.enabled && existing.action === 'block') {
      const execResult = await this.provider.unblock(existing.target, port, rollbackReason, existing.name.replace(/\s+/g, '_'));
      if (!execResult.applied) {
        await this.rules.updateOne({ ruleId: id }, { enforcementStatus: 'failed' });
        const failEvent = await this.recordEvent(existing.target, port, 'failed', `Rollback FAILED for ${id}: ${execResult.detail}`, execResult.simulation, existing.incidentId);
        await this.logAudit('critical', `Firewall rule ${id} rollback FAILED by ${actor}`, { ruleId: id, incidentId: existing.incidentId, detail: execResult.detail });
        return { rule: existing, event: failEvent, rolledBack: false, error: execResult.detail };
      }
    }
    const now = new Date().toISOString();
    const updated = await this.rules.findOneAndUpdate(
      { ruleId: id },
      { enabled: false, enforcementStatus: 'rolled_back', rolledBackAt: now, rollbackReason },
      { new: true },
    ).lean();
    const event = await this.recordEvent(existing.target, port, 'allowed', `Rule ${id} rolled back: ${rollbackReason}`, this.simulation, existing.incidentId);
    await this.logAudit('info', `Firewall rule ${id} rolled back by ${actor}`, { ruleId: id, incidentId: existing.incidentId, target: existing.target, reason: rollbackReason });
    return { rule: updated, event, rolledBack: true };
  }

  async cleanupExpiredRules() {
    if (typeof this.rules?.find !== 'function') return { cleanedCount: 0, ruleIds: [] as string[] };
    const now = new Date().toISOString();
    const expired = await this.rules.find({
      enabled: true,
      expiresAt: { $exists: true, $ne: null, $lte: now },
    }).lean();
    const ruleIds: string[] = [];
    for (const rule of expired) {
      const port = rule.port ?? 443;
      let providerOk = true;
      if (this.simulation || this.liveAuthorizedByEnv) {
        try {
          if (rule.action === 'block') {
            const res = await this.provider.unblock(rule.target, port, `TTL expired at ${rule.expiresAt}`, rule.name.replace(/\s+/g, '_'));
            providerOk = res.applied;
          }
        } catch (err) {
          providerOk = false;
          this.logger.warn(`Failed to remove expired rule ${rule.ruleId} from provider: ${(err as Error).message}`);
        }
      }
      await this.rules.updateOne(
        { ruleId: rule.ruleId },
        providerOk
          ? { enabled: false, enforcementStatus: 'expired_cleaned', rolledBackAt: now, rollbackReason: `TTL expired (${rule.ttlSeconds ?? 0}s)` }
          : { enforcementStatus: 'failed' },
      );
      await this.recordEvent(
        rule.target,
        port,
        providerOk ? 'allowed' : 'failed',
        providerOk ? `Temporary rule ${rule.ruleId} expired and cleaned up` : `Failed to expire rule ${rule.ruleId}`,
        this.simulation,
        rule.incidentId,
      );
      await this.logAudit(providerOk ? 'info' : 'critical', `Expired firewall rule ${rule.ruleId} cleanup ${providerOk ? 'completed' : 'failed'}`, { ruleId: rule.ruleId, incidentId: rule.incidentId, target: rule.target });
      if (providerOk) ruleIds.push(rule.ruleId);
    }
    return { cleanedCount: ruleIds.length, ruleIds };
  }

  async emergencyRollbackSentraRules(dto: RollbackFirewallRuleDto = {}, actor = 'Admin') {
    this.assertLiveProviderAndConfirmation(dto.confirmRealFirewall, dto.confirmationPhrase);
    const activeRules = await this.rules.find({ enabled: true }).lean();
    const rolledBackRuleIds: string[] = [];
    const failedRuleIds: string[] = [];
    const now = new Date().toISOString();
    const reason = dto.reason?.trim() || `Emergency rollback of Sentra-created rules by ${actor}`;

    for (const rule of activeRules) {
      const port = rule.port ?? 443;
      let providerOk = true;
      let detail = '';
      try {
        if (rule.action === 'block') {
          const res = await this.provider.unblock(rule.target, port, reason, rule.name.replace(/\s+/g, '_'));
          providerOk = res.applied;
          detail = res.detail;
        }
      } catch (err) {
        providerOk = false;
        detail = (err as Error).message;
        this.logger.warn(`Emergency rollback provider error on ${rule.ruleId}: ${detail}`);
      }
      if (providerOk) {
        await this.rules.updateOne(
          { ruleId: rule.ruleId },
          { enabled: false, enforcementStatus: 'rolled_back', rolledBackAt: now, rollbackReason: reason },
        );
        await this.recordEvent(rule.target, port, 'allowed', `Emergency rollback: rule ${rule.ruleId} disabled`, this.simulation, rule.incidentId);
        rolledBackRuleIds.push(rule.ruleId);
      } else {
        await this.rules.updateOne({ ruleId: rule.ruleId }, { enforcementStatus: 'failed' });
        await this.recordEvent(rule.target, port, 'failed', `Emergency rollback FAILED for ${rule.ruleId}: ${detail}`, this.simulation, rule.incidentId);
        failedRuleIds.push(rule.ruleId);
      }
    }

    await this.logAudit('critical', `Emergency rollback completed by ${actor}: ${rolledBackRuleIds.length} rolled back, ${failedRuleIds.length} failed`, {
      rolledBackRuleIds,
      failedRuleIds,
      simulation: this.simulation,
    });
    return { rolledBackCount: rolledBackRuleIds.length, ruleIds: rolledBackRuleIds, failedRuleIds, simulation: this.simulation };
  }

  async verifyRule(id: string) {
    const rule = await this.rules.findOne({ ruleId: id }).lean();
    if (!rule) throw new NotFoundException('Firewall rule not found');
    const port = rule.port ?? 443;
    const expired = Boolean(rule.expiresAt && rule.expiresAt <= new Date().toISOString());
    const prefix = rule.action === 'allow' ? 'SentraAllow' : 'SentraBlock';
    const rawName = rule.name.replace(/\s+/g, '_');
    const safeName = rawName.startsWith('SentraBlock_') || rawName.startsWith('SentraAllow_')
      ? rawName
      : `${prefix}_${rawName}`;

    let providerVerified = true;
    let enforcementStatus = rule.enforcementStatus ?? (this.simulation ? 'verified_simulated' : 'verified_live');
    if (this.liveAuthorizedByEnv && rule.enabled) {
      providerVerified = await this.provider.verifyRuleExists(safeName);
      enforcementStatus = providerVerified ? 'verified_live' : 'failed';
      if (enforcementStatus !== rule.enforcementStatus && typeof this.rules.updateOne === 'function') {
        await this.rules.updateOne({ ruleId: id }, { enforcementStatus });
      }
    }

    return {
      ruleId: rule.ruleId,
      target: rule.target,
      port,
      ruleName: safeName,
      enabled: rule.enabled,
      providerVerified,
      enforcementStatus,
      simulation: this.simulation,
      incidentId: rule.incidentId ?? null,
      expiresAt: rule.expiresAt ?? null,
      expired,
      verifiedAt: new Date().toISOString(),
    };
  }

  private async recordEvent(
    destination: string,
    port: number,
    action: 'blocked' | 'allowed' | 'failed',
    reason: string,
    simulation = true,
    incidentId?: string,
  ) {
    const event = await this.events.create({
      eventId: this.shortId('FW'),
      source: this.provider.simulation ? 'windows-defender-firewall-adapter' : 'windows-defender-firewall-live',
      destination,
      port,
      action,
      reason,
      simulation,
      incidentId,
      timestamp: new Date().toISOString(),
    });
    const payload = event.toObject();
    this.gateway.emitEvent('firewall:event', payload);
    return payload;
  }
}
