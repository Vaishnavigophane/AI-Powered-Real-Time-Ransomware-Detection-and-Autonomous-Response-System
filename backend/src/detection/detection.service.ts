import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { firstValueFrom } from 'rxjs';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Incident } from '../schemas/incident.schema';

const AI_ENGINE_URL = process.env.AI_ENGINE_URL || 'http://localhost:8000';

@Injectable()
export class DetectionService {
  private readonly logger = new Logger(DetectionService.name);

  constructor(
    private readonly http: HttpService,
    @InjectModel(Incident.name) private readonly incidentModel: Model<Incident>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async analyzeEvents(events: any[]): Promise<any> {
    try {
      const { data } = await firstValueFrom(
        this.http.post(`${AI_ENGINE_URL}/api/detection/analyze`, { events }),
      );

      this.eventEmitter.emit('detection.result', data);

      if (data.detection?.is_ransomware) {
        this.logger.warn(
          `RANSOMWARE DETECTED! Confidence: ${data.detection.confidence}`,
        );
        this.eventEmitter.emit('ransomware.detected', {
          detection: data.detection,
          events,
        });
      }

      return data;
    } catch (error: any) {
      this.logger.error(`Detection failed: ${error.message}`);
      throw error;
    }
  }

  async getStatus(): Promise<any> {
    try {
      const { data } = await firstValueFrom(
        this.http.get(`${AI_ENGINE_URL}/api/detection/status`),
      );
      return data;
    } catch {
      return { model_trained: false, stats: {}, error: 'AI Engine not reachable' };
    }
  }

  async getIncidents(limit = 50, skip = 0): Promise<Incident[]> {
    return this.incidentModel
      .find()
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .exec();
  }

  async getStats(): Promise<any> {
    const total = await this.incidentModel.countDocuments();
    const ransomware = await this.incidentModel.countDocuments({
      is_ransomware: true,
    });
    return { total, ransomware, benign: total - ransomware };
  }
}
