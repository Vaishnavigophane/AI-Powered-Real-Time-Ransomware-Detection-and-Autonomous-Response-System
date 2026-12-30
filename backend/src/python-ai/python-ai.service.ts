import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AnalyzeBehaviorDto } from '../detection/detection.dto';

export interface DetectionProviderResult {
  prediction: 'benign' | 'ransomware' | 'suspicious';
  modelScore: number;
  scoreMeaning: string;
  riskLevel: string;
  threatType: string;
  severity: string;
  contributingFeatures: Array<{ feature: string; value: unknown; impact: number }>;
  recommendedResponse: string;
  modelVersion: string;
  detectionTimestamp: string;
  provider: string;
}

@Injectable()
export class PythonAiService {
  private readonly logger = new Logger(PythonAiService.name);

  constructor(private readonly config: ConfigService) {}

  async analyze(features: AnalyzeBehaviorDto): Promise<DetectionProviderResult> {
    const url = this.config.get<string>('AI_ENGINE_URL');
    if (url && typeof fetch === 'function') {
      try {
        const res = await fetch(`${url}/analyze`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(features),
          signal: AbortSignal.timeout(2500),
        });
        if (res.ok) return (await res.json()) as DetectionProviderResult;
        throw new Error(`AI engine returned HTTP ${res.status}`);
      } catch (err) {
        this.logger.error(`AI engine unavailable: ${(err as Error).message}`);
        throw new ServiceUnavailableException('AI detection model is unavailable');
      }
    }
    throw new ServiceUnavailableException('AI_ENGINE_URL is not configured');
  }

  async explain(payload: Record<string, unknown>) {
    const url = this.config.get<string>('AI_ENGINE_URL');
    if (url && typeof fetch === 'function') {
      try {
        const res = await fetch(`${url}/explain`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(2500),
        });
        if (res.ok) return await res.json();
        throw new Error(`AI engine returned HTTP ${res.status}`);
      } catch (err) {
        this.logger.warn(`SHAP service unavailable: ${(err as Error).message}`);
      }
    }
    return null;
  }
}
