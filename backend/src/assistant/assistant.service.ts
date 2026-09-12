import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

const AI_ENGINE_URL = process.env.AI_ENGINE_URL || 'http://localhost:8000';

@Injectable()
export class AssistantService {
  constructor(private readonly http: HttpService) {}

  async query(question: string, context?: string) {
    const { data } = await firstValueFrom(
      this.http.post(`${AI_ENGINE_URL}/api/assistant/query`, { question, context })
    );
    return data;
  }

  async initialize() {
    const { data } = await firstValueFrom(
      this.http.post(`${AI_ENGINE_URL}/api/assistant/init`)
    );
    return data;
  }

  async getStatus() {
    const { data } = await firstValueFrom(
      this.http.get(`${AI_ENGINE_URL}/api/assistant/status`)
    );
    return data;
  }
}
