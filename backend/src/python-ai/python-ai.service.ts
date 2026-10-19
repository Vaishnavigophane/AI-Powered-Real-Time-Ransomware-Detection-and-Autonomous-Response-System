import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AnalyzeBehaviorDto } from '../detection/detection.dto';

export interface DetectionProviderResult {
  prediction: 'benign' | 'ransomware' | 'suspicious';
  probability: number;
  confidence: number;
  threatType: string;
  severity: string;
  contributingFeatures: Array<{ feature: string; value: unknown; importance: number; direction: 'positive' | 'negative' }>;
  recommendedResponse: string;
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
      } catch (err) {
        this.logger.warn(`AI engine unavailable; using mock detector: ${(err as Error).message}`);
      }
    }
    return this.mockAnalyze(features);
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
      } catch (err) {
        this.logger.warn(`SHAP service unavailable; using mock explainer: ${(err as Error).message}`);
      }
    }
    return null;
  }

  private mockAnalyze(features: AnalyzeBehaviorDto): DetectionProviderResult {
    const valueOf = (value: number | null | undefined) => value ?? 0;
    const weighted =
      valueOf(features.fileCreationRate) * 0.9 +
      valueOf(features.fileModificationRate) * 1.1 +
      valueOf(features.fileDeletionRate) * 0.8 +
      valueOf(features.registryOperations) * 0.25 +
      valueOf(features.networkConnections) * 0.2 +
      valueOf(features.dnsRequests) * 0.18 +
      valueOf(features.suspiciousApiCalls) * 2.2;
    const probability = Math.min(0.99, Math.max(0.05, weighted / 180));
    const prediction = probability > 0.72 ? 'ransomware' : probability > 0.45 ? 'suspicious' : 'benign';
    const severity = probability > 0.85 ? 'critical' : probability > 0.72 ? 'high' : probability > 0.45 ? 'medium' : 'low';
    const contributingFeatures = [
      ['fileModificationRate', features.fileModificationRate],
      ['fileCreationRate', features.fileCreationRate],
      ['suspiciousApiCalls', features.suspiciousApiCalls],
      ['registryOperations', features.registryOperations],
      ['dnsRequests', features.dnsRequests],
    ]
      .filter(([, value]) => value !== null && value !== undefined)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 5)
      .map(([feature, value], index) => ({
        feature: String(feature),
        value,
        importance: Number((0.32 - index * 0.05).toFixed(2)),
        direction: 'positive' as const,
      }));

    return {
      prediction,
      probability: Number(probability.toFixed(2)),
      confidence: Math.round(probability * 100),
      threatType: prediction === 'ransomware' ? 'Ransomware behavior' : prediction === 'suspicious' ? 'Suspicious behavior' : 'Benign activity',
      severity,
      contributingFeatures,
      recommendedResponse:
        prediction === 'ransomware'
          ? 'Terminate process, isolate host, block outbound indicators, capture forensic snapshot'
          : prediction === 'suspicious'
            ? 'Create incident for analyst review and increase endpoint monitoring'
            : 'Log event and continue monitoring',
      provider: 'mock-behavioral-detector',
    };
  }
}
