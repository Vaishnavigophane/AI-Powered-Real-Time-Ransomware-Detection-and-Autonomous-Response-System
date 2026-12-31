import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Model } from 'mongoose';
import { SecurityEventsGateway } from '../common/security-events.gateway';
import { ResponseAction } from '../schemas/response-action.schema';
import { SystemLog } from '../schemas/system-log.schema';
import { AuthorizeResponseDto, ExecuteResponseDto } from './response.dto';
import { RESPONSE_PROVIDER, ResponseProvider } from './response.provider';

@Injectable()
export class ResponseService {
  constructor(
    @InjectModel(ResponseAction.name) private readonly actions: Model<ResponseAction>,
    @Inject(RESPONSE_PROVIDER) private readonly provider: ResponseProvider,
    private readonly gateway: SecurityEventsGateway,
    @Optional() @InjectModel(SystemLog.name) private readonly logs?: Model<SystemLog>,
  ) {}

  findAll() {
    return this.actions.find().sort({ startedAt: -1 }).lean();
  }

  async findOne(id: string) {
    const action = await this.actions.findOne({ actionId: id }).lean();
    if (!action) throw new NotFoundException('Response action not found');
    return action;
  }

  private async logAudit(severity: string, message: string, metadata: Record<string, unknown>) {
    if (!this.logs || typeof this.logs.create !== 'function') return;
    await this.logs.create({
      category: 'response',
      severity,
      message,
      metadata,
      timestamp: new Date().toISOString(),
    });
  }

  async execute(dto: ExecuteResponseDto) {
    const started = new Date().toISOString();
    const actionId = `RA-${randomUUID().slice(0, 8).toUpperCase()}`;

    // Explicit human-in-the-loop gate when authorization is requested (e.g. before real firewall changes).
    if (dto.requiresAuthorization) {
      const pending = await this.actions.create({
        actionId,
        incidentId: dto.incidentId,
        actionType: dto.actionType,
        target: dto.target,
        reason: dto.reason,
        status: 'pending_authorization',
        startedAt: started,
        result: 'Awaiting explicit administrator authorization before execution.',
        simulation: true,
        requiresAuthorization: true,
        threatScore: dto.threatScore,
        explanation: dto.explanation,
        firewallRecommendationId: dto.firewallRecommendationId,
      });
      await this.logAudit('high', `Autonomous action ${actionId} queued for authorization (${dto.actionType} on ${dto.target})`, {
        actionId,
        incidentId: dto.incidentId,
        threatScore: dto.threatScore,
      });
      this.gateway.emitEvent('response:started', { actionId: pending.actionId, incidentId: pending.incidentId, status: 'pending_authorization' });
      return pending;
    }

    const execution = await this.provider.execute(dto);
    const action = await this.actions.create({
      actionId,
      incidentId: dto.incidentId,
      actionType: dto.actionType,
      target: dto.target,
      reason: dto.reason,
      status: 'success',
      startedAt: started,
      completedAt: new Date().toISOString(),
      result: execution.result,
      simulation: execution.simulation,
      requiresAuthorization: false,
      threatScore: dto.threatScore,
      explanation: dto.explanation,
      firewallRecommendationId: dto.firewallRecommendationId,
    });
    await this.logAudit('medium', `Response action ${actionId} completed (${dto.actionType}, simulation=${execution.simulation})`, {
      actionId,
      incidentId: dto.incidentId,
      target: dto.target,
    });
    this.gateway.emitEvent('response:started', { actionId: action.actionId, incidentId: action.incidentId });
    this.gateway.emitEvent('response:completed', action.toObject());
    return action;
  }

  async authorize(id: string, dto: AuthorizeResponseDto, actor = 'Admin') {
    const existing = await this.actions.findOne({ actionId: id }).lean();
    if (!existing) throw new NotFoundException('Response action not found');
    const execution = await this.provider.execute({
      incidentId: existing.incidentId,
      actionType: existing.actionType as ExecuteResponseDto['actionType'],
      target: existing.target,
      reason: existing.reason,
    });
    const now = new Date().toISOString();
    const updated = await this.actions.findOneAndUpdate(
      { actionId: id },
      {
        status: 'success',
        completedAt: now,
        authorizedBy: actor,
        authorizedAt: now,
        simulation: execution.simulation,
        result: `${execution.result} (Authorized by ${actor}${dto.note ? `: ${dto.note}` : ''})`,
      },
      { new: true },
    ).lean();
    await this.logAudit('high', `Response action ${id} authorized and executed by ${actor}`, {
      actionId: id,
      target: existing.target,
      simulation: execution.simulation,
    });
    this.gateway.emitEvent('response:completed', updated);
    return updated;
  }

  async reject(id: string, dto: AuthorizeResponseDto, actor = 'Admin') {
    const now = new Date().toISOString();
    const updated = await this.actions.findOneAndUpdate(
      { actionId: id },
      {
        status: 'rejected',
        completedAt: now,
        authorizedBy: actor,
        authorizedAt: now,
        result: `Rejected by ${actor}${dto.note ? `: ${dto.note}` : ''}. No change applied.`,
      },
      { new: true },
    ).lean();
    if (!updated) throw new NotFoundException('Response action not found');
    await this.logAudit('info', `Response action ${id} rejected by ${actor}`, { actionId: id });
    this.gateway.emitEvent('response:completed', updated);
    return updated;
  }
}
