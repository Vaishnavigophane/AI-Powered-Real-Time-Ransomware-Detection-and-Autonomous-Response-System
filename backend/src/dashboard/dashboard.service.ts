import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Incident } from '../schemas/incident.schema';
import { Action } from '../schemas/action.schema';

@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(
    @InjectModel(Incident.name) private incidentModel: Model<Incident>,
    @InjectModel(Action.name) private actionModel: Model<Action>,
  ) {}

  async getSummary() {
    try {
      const [total, ransomware, actions, recentIncidents, recentActions] = await this.withTimeout(Promise.all([
        this.incidentModel.countDocuments(),
        this.incidentModel.countDocuments({ is_ransomware: true }),
        this.actionModel.countDocuments(),
        this.incidentModel.find().sort({ createdAt: -1 }).limit(5).exec(),
        this.actionModel.find().sort({ createdAt: -1 }).limit(5).exec(),
      ]));

      // Daily detections for last 7 days
      const days = [];
      for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        date.setHours(0, 0, 0, 0);
        const nextDate = new Date(date);
        nextDate.setDate(nextDate.getDate() + 1);

        const count = await this.withTimeout(this.incidentModel.countDocuments({
          createdAt: { $gte: date, $lt: nextDate },
          is_ransomware: true,
        }));

        days.push({
          date: date.toISOString().split('T')[0],
          ransomware: count,
        });
      }

      return {
        stats: {
          total_detections: total,
          ransomware_detected: ransomware,
          benign: total - ransomware,
          actions_taken: actions,
          detection_rate: total ? Math.round((ransomware / total) * 100) : 0,
        },
        recent_incidents: recentIncidents,
        recent_actions: recentActions,
        chart_data: days,
      };
    } catch (error) {
      this.logger.warn(`Dashboard data unavailable: ${error.message}`);
      return {
        stats: {
          total_detections: 0,
          ransomware_detected: 0,
          benign: 0,
          actions_taken: 0,
          detection_rate: 0,
        },
        recent_incidents: [],
        recent_actions: [],
        chart_data: [],
      };
    }
  }

  private async withTimeout<T>(operation: Promise<T>): Promise<T> {
    return Promise.race([
      operation,
      new Promise<T>((_, reject) =>
        setTimeout(() => reject(new Error('Database request timed out')), 5000),
      ),
    ]);
  }
}
