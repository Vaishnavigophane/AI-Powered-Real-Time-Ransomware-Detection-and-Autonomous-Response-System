import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { firstValueFrom } from 'rxjs';
import { OnEvent } from '@nestjs/event-emitter';
import { Action } from '../schemas/action.schema';

const AI_ENGINE_URL = process.env.AI_ENGINE_URL || 'http://localhost:8000';

@Injectable()
export class ResponseService {
  private readonly logger = new Logger(ResponseService.name);

  constructor(
    private readonly http: HttpService,
    @InjectModel(Action.name) private actionModel: Model<Action>,
  ) {}

  @OnEvent('ransomware.detected')
  async handleRansomwareDetected(payload: any) {
    this.logger.warn('Auto-executing response actions...');
    await this.executeResponse(payload.detection, payload.events || []);
  }

  async executeResponse(detectionResult: any, events: any[]): Promise<any> {
    const { data } = await firstValueFrom(
      this.http.post(`${AI_ENGINE_URL}/api/response/execute`, {
        detection_result: detectionResult,
        events,
      })
    );
    await this.logActions(data.actions || []);
    return data;
  }

  async killProcess(pid: number): Promise<any> {
    const { data } = await firstValueFrom(
      this.http.post(`${AI_ENGINE_URL}/api/response/kill`, { pid })
    );
    await this.logActions([data]);
    return data;
  }

  async quarantineFile(filePath: string): Promise<any> {
    const { data } = await firstValueFrom(
      this.http.post(`${AI_ENGINE_URL}/api/response/quarantine`, { file_path: filePath })
    );
    await this.logActions([data]);
    return data;
  }

  async blockIp(ip: string): Promise<any> {
    const { data } = await firstValueFrom(
      this.http.post(`${AI_ENGINE_URL}/api/response/block-ip`, { ip })
    );
    await this.logActions([data]);
    return data;
  }

  async isolateNetwork(): Promise<any> {
    const { data } = await firstValueFrom(
      this.http.post(`${AI_ENGINE_URL}/api/response/isolate`)
    );
    await this.logActions([data]);
    return data;
  }

  async getActions(limit = 50): Promise<Action[]> {
    return this.withDatabaseFallback(
      this.actionModel.find().sort({ createdAt: -1 }).limit(limit).exec(),
      [],
    );
  }

  private async logActions(actions: any[]): Promise<void> {
    for (const action of actions) {
      await this.actionModel.create({
        action: action.action,
        status: action.status,
        detail: action.detail || '',
        metadata: action,
      });
    }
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
      this.logger.warn(`Action history unavailable: ${error.message}`);
      return fallback;
    }
  }
}
