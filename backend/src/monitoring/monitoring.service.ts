import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Model } from 'mongoose';
import { SecurityEventsGateway } from '../common/security-events.gateway';
import { SecurityEvent } from '../schemas/security-event.schema';
import { CreateSecurityEventDto, EndpointSnapshotDto } from './monitoring.dto';

@Injectable()
export class MonitoringService {
  private readonly latestSnapshots = new Map<string, EndpointSnapshotDto & { observedAt: string }>();

  constructor(
    @InjectModel(SecurityEvent.name) private readonly events: Model<SecurityEvent>,
    private readonly gateway: SecurityEventsGateway,
  ) {}

  findAll(query: { eventType?: string; severity?: string; host?: string; limit?: number; offset?: number }) {
    const filter: Record<string, unknown> = {};
    if (query.eventType) filter.eventType = query.eventType;
    if (query.severity) filter.severity = query.severity;
    if (query.host) filter.host = query.host;
    return this.events.find(filter).sort({ timestamp: -1 }).skip(query.offset ?? 0).limit(query.limit ?? 100).lean();
  }

  async create(dto: CreateSecurityEventDto) {
    const event = await this.events.create({
      ...dto,
      eventId: dto.eventId ?? `LE-${randomUUID().slice(0, 8).toUpperCase()}`,
      timestamp: new Date().toISOString(),
      source: dto.source ?? 'backend',
      sourceType: dto.sourceType ?? 'seed',
      metadata: dto.metadata ?? {},
    });
    this.gateway.emitEvent('security:event', event.toObject());
    return event;
  }

  saveSnapshot(dto: EndpointSnapshotDto) {
    const snapshot = {
      ...dto,
      observedAt: dto.observedAt ?? new Date().toISOString(),
      networks: dto.networks ?? [],
      openWindows: dto.openWindows ?? [],
      openedFiles: dto.openedFiles ?? [],
      topProcesses: dto.topProcesses ?? [],
      externalConnections: dto.externalConnections ?? [],
    };
    this.latestSnapshots.set(dto.endpointId, snapshot);
    this.gateway.emitEvent('monitoring:snapshot', snapshot);
    return { ok: true, endpointId: dto.endpointId, observedAt: snapshot.observedAt };
  }

  getSnapshots() {
    return Array.from(this.latestSnapshots.values());
  }
}
