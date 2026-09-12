import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Incident } from '../schemas/incident.schema';
import { Action } from '../schemas/action.schema';

@Injectable()
export class IncidentService {
  private readonly logger = new Logger(IncidentService.name);

  constructor(
    @InjectModel(Incident.name) private incidentModel: Model<Incident>,
    @InjectModel(Action.name) private actionModel: Model<Action>,
  ) {}

  async getAll(limit = 50, skip = 0) {
    return this.withDatabaseFallback(Promise.all([
      this.incidentModel.find().sort({ createdAt: -1 }).skip(skip).limit(limit).exec(),
      this.incidentModel.countDocuments(),
    ]).then(([incidents, total]) => ({ incidents, total, limit, skip })), {
      incidents: [], total: 0, limit, skip,
    });
  }

  async getById(id: string) {
    return this.withDatabaseFallback(this.incidentModel.findById(id).exec(), null);
  }

  async getStats() {
    return this.withDatabaseFallback(this.getPersistedStats(), {
      total: 0, ransomware: 0, benign: 0, actionsCount: 0, detectionRate: 0, recent: 0,
    });
  }

  private async getPersistedStats() {
    const [total, ransomware, actionsCount] = await Promise.all([
      this.incidentModel.countDocuments(),
      this.incidentModel.countDocuments({ is_ransomware: true }),
      this.actionModel.countDocuments(),
    ]);

    // Recent 7 days chart data
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recent = await this.incidentModel.find({ createdAt: { $gte: sevenDaysAgo } }).exec();

    return {
      total,
      ransomware,
      benign: total - ransomware,
      actionsCount,
      detectionRate: total ? Math.round((ransomware / total) * 100) : 0,
      recent: recent.length,
    };
  }

  async deleteById(id: string) {
    return this.incidentModel.findByIdAndDelete(id).exec();
  }

  private async withDatabaseFallback<T>(operation: Promise<T>, fallback: T): Promise<T> {
    try {
      return await Promise.race([
        operation,
        new Promise<T>((_, reject) =>
          setTimeout(() => reject(new Error('Database request timed out')), 5000),
        ),
      ]);
    } catch (error) {
      this.logger.warn(`Incident data unavailable: ${error.message}`);
      return fallback;
    }
  }
}
