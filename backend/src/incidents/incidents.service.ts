import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Model } from 'mongoose';
import { SecurityEventsGateway } from '../common/security-events.gateway';
import { Incident } from '../schemas/incident.schema';
import { CreateIncidentDto, UpdateIncidentDto } from './incidents.dto';

@Injectable()
export class IncidentsService {
  constructor(
    @InjectModel(Incident.name) private readonly incidents: Model<Incident>,
    private readonly gateway: SecurityEventsGateway,
  ) {}

  findAll(query: { severity?: string; status?: string; host?: string; limit?: number; offset?: number }) {
    const filter: Record<string, unknown> = {};
    if (query.severity) filter.severity = query.severity;
    if (query.status) filter.status = query.status;
    if (query.host) filter.affectedHost = query.host;
    return this.incidents.find(filter).sort({ detectedAt: -1 }).skip(query.offset ?? 0).limit(query.limit ?? 100).lean();
  }

  async findOne(id: string) {
    const incident = await this.incidents.findOne({ incidentId: id }).lean();
    if (!incident) throw new NotFoundException('Incident not found');
    return incident;
  }

  async create(dto: CreateIncidentDto) {
    const incident = await this.incidents.create({
      ...dto,
      incidentId: dto.incidentId ?? `INC-${randomUUID().slice(0, 8).toUpperCase()}`,
      source: 'Sentra AI',
      detectedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      timeline: [{ time: new Date().toISOString(), message: 'Incident created' }],
      responseActions: [],
      notes: [],
    });
    this.gateway.emitEvent('incident:created', incident.toObject());
    return incident;
  }

  async update(id: string, dto: UpdateIncidentDto) {
    const incident = await this.incidents
      .findOneAndUpdate({ incidentId: id }, { ...dto, updatedAt: new Date().toISOString() }, { new: true })
      .lean();
    if (!incident) throw new NotFoundException('Incident not found');
    this.gateway.emitEvent('incident:updated', incident);
    return incident;
  }

  async remove(id: string) {
    const result = await this.incidents.deleteOne({ incidentId: id });
    if (!result.deletedCount) throw new NotFoundException('Incident not found');
    return { deleted: true, incidentId: id };
  }
}
