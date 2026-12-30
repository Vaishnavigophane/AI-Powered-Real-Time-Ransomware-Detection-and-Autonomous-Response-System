import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Model } from 'mongoose';
import { SecurityEventsGateway } from '../common/security-events.gateway';
import { ResponseAction } from '../schemas/response-action.schema';
import { ExecuteResponseDto } from './response.dto';
import { RESPONSE_PROVIDER, ResponseProvider } from './response.provider';

@Injectable()
export class ResponseService {
  constructor(
    @InjectModel(ResponseAction.name) private readonly actions: Model<ResponseAction>,
    @Inject(RESPONSE_PROVIDER) private readonly provider: ResponseProvider,
    private readonly gateway: SecurityEventsGateway,
  ) {}

  findAll() {
    return this.actions.find().sort({ startedAt: -1 }).lean();
  }

  async findOne(id: string) {
    const action = await this.actions.findOne({ actionId: id }).lean();
    if (!action) throw new NotFoundException('Response action not found');
    return action;
  }

  async execute(dto: ExecuteResponseDto) {
    const execution = await this.provider.execute(dto);
    const started = new Date().toISOString();
    const action = await this.actions.create({
      actionId: `RA-${randomUUID().slice(0, 8).toUpperCase()}`,
      incidentId: dto.incidentId,
      actionType: dto.actionType,
      target: dto.target,
      reason: dto.reason,
      status: 'success',
      startedAt: started,
      completedAt: new Date().toISOString(),
      result: execution.result,
      simulation: execution.simulation,
    });
    this.gateway.emitEvent('response:started', { actionId: action.actionId, incidentId: action.incidentId });
    this.gateway.emitEvent('response:completed', action.toObject());
    return action;
  }
}
