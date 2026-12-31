import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SystemLog } from '../schemas/system-log.schema';

@Injectable()
export class LogsService {
  constructor(@InjectModel(SystemLog.name) private readonly logs: Model<SystemLog>) {}

  findAll(query: { category?: string; severity?: string; limit?: number; offset?: number }) {
    const filter: Record<string, unknown> = {};
    if (query.category) filter.category = query.category;
    if (query.severity) filter.severity = query.severity;
    const limit = Math.min(Math.max(Number(query.limit) || 100, 1), 500);
    const offset = Math.max(Number(query.offset) || 0, 0);
    return this.logs.find(filter).sort({ timestamp: -1 }).skip(offset).limit(limit).lean();
  }

  record(category: string, severity: string, message: string, metadata: Record<string, unknown> = {}) {
    return this.logs.create({
      category,
      severity,
      message,
      metadata,
      timestamp: new Date().toISOString(),
    });
  }
}
