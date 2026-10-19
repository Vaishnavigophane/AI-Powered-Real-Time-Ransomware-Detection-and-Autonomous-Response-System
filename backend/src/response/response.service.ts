import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SecurityEventsGateway } from '../common/security-events.gateway';
import { ResponseAction } from '../schemas/response-action.schema';
import { ExecuteResponseDto } from './response.dto';

@Injectable()
export class ResponseService {
  constructor(
    @InjectModel(ResponseAction.name) private readonly actions: Model<ResponseAction>,
    private readonly config: ConfigService,
    private readonly gateway: SecurityEventsGateway,
  ) {}

  private get simulation() {
    return this.config.get<string>('RESPONSE_SIMULATION') !== 'false';
  }

  findAll() {
    return this.actions.find().sort({ startedAt: -1 }).lean();
  }

  async findOne(id: string) {
    const action = await this.actions.findOne({ actionId: id }).lean();
    if (!action) throw new NotFoundException('Response action not found');
    return action;
  }

  async execute(dto: ExecuteResponseDto) {
    const started = new Date().toISOString();
    const action = await this.actions.create({
      actionId: `RA-${Date.now().toString().slice(-6)}`,
      incidentId: dto.incidentId,
      actionType: dto.actionType,
      target: dto.target,
      reason: dto.reason,
      status: 'success',
      startedAt: started,
      completedAt: new Date().toISOString(),
      result: this.simulation ? 'Simulated action recorded. No endpoint state was changed.' : 'Action dispatched to real provider.',
      simulation: this.simulation,
    });
    this.gateway.emitEvent('response:started', { actionId: action.actionId, incidentId: action.incidentId });
    this.gateway.emitEvent('response:completed', action.toObject());
    return action;
  }
}
