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
  contributingFeatures: Array<{ feature: string; value: unknown; impact: number; shapValue?: number; category?: string; direction?: string }>;
  categoryBreakdown?: Record<string, number>;
  activeFeatureCount?: number;
  totalFeatureCount?: number;
  recommendedResponse: string;
  modelVersion: string;
  selectedModel?: string;
  framework?: string;
  featureVersion?: string;
  detectionTimestamp: string;
  provider: string;
  host?: string;
  sampleMetadata?: Record<string, unknown> | null;
}

@Injectable()
export class PythonAiService {
  private readonly logger = new Logger(PythonAiService.name);

  constructor(private readonly config: ConfigService) {}

  private get baseUrl(): string | undefined {
    return this.config.get<string>('AI_ENGINE_URL');
  }

  async analyze(features: AnalyzeBehaviorDto): Promise<DetectionProviderResult> {
    const url = this.baseUrl;
    if (url && typeof fetch === 'function') {
      try {
        const res = await fetch(`${url}/analyze`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(features),
          signal: AbortSignal.timeout(15000),
        });
        if (res.ok) return (await res.json()) as DetectionProviderResult;
        throw new Error(`AI engine returned HTTP ${res.status}`);
      } catch (err) {
        this.logger.error(`AI engine unavailable: ${(err as Error).message}`);
        throw new ServiceUnavailableException('Endpoint window detection model is not installed (use MLRan Scikit-learn / PyTorch models)');
      }
    }
    throw new ServiceUnavailableException('AI_ENGINE_URL is not configured');
  }

  async explain(payload: Record<string, unknown>) {
    const url = this.baseUrl;
    if (url && typeof fetch === 'function') {
      try {
        const res = await fetch(`${url}/explain`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(15000),
        });
        if (res.ok) return await res.json();
      } catch (err) {
        this.logger.warn(`SHAP service unavailable: ${(err as Error).message}`);
      }
    }
    return null;
  }

  private async getJson<T>(path: string, timeoutMs = 6000): Promise<T> {
    const url = this.baseUrl;
    if (!url || typeof fetch !== 'function') throw new ServiceUnavailableException('AI_ENGINE_URL is not configured');
    try {
      const res = await fetch(`${url}${path}`, { signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) return (await res.json()) as T;
      throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      this.logger.error(`AI engine GET ${path} failed: ${(err as Error).message}`);
      throw new ServiceUnavailableException(`AI engine endpoint ${path} unavailable`);
    }
  }

  private async postJson<T>(path: string, payload: unknown, timeoutMs = 25000): Promise<T> {
    const url = this.baseUrl;
    if (!url || typeof fetch !== 'function') throw new ServiceUnavailableException('AI_ENGINE_URL is not configured');
    try {
      const res = await fetch(`${url}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return (await res.json()) as T;
      throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      this.logger.error(`AI engine POST ${path} failed: ${(err as Error).message}`);
      throw new ServiceUnavailableException(`AI engine endpoint ${path} unavailable`);
    }
  }

  getMlranInfo() { return this.getJson<Record<string, unknown>>('/mlran/info'); }
  getMlranSamples() { return this.getJson<Array<Record<string, unknown>>>('/mlran/samples'); }
  analyzeMlran(payload: { sampleId?: number; host?: string; features?: Record<string, number> }) {
    return this.postJson<DetectionProviderResult>('/mlran/analyze', payload);
  }
  getPytorchInfo() { return this.getJson<Record<string, unknown>>('/pytorch/info'); }
  analyzePytorch(payload: { sampleId?: number; host?: string; features?: Record<string, number> }) {
    return this.postJson<DetectionProviderResult>('/pytorch/analyze', payload);
  }
  getRagStatus() { return this.getJson<Record<string, unknown>>('/rag/status', 5000); }
  analyzeSandbox(payload: { runId?: string; host: string; features: Record<string, unknown>; networkSummary?: Array<Record<string, unknown>> }) {
    return this.postJson<DetectionProviderResult & {
      heuristicScore?: number;
      scoringMode?: string;
      modelTrained?: boolean;
      explanation?: string;
      networkEvaluation?: Record<string, unknown>;
      firewallRecommendations?: Array<{
        ip: string;
        port: number;
        domain?: string;
        threatScore: number;
        severity: string;
        reason: string;
        recommendedRuleName: string;
        simulationDefault: boolean;
        requiresAuthorizationForRealFirewall: boolean;
      }>;
    }>('/sandbox/analyze', payload, 15000);
  }
  evaluateNetwork(connections: Array<Record<string, unknown>>) {
    return this.postJson<{
      connections: Array<Record<string, unknown>>;
      recommendations: Array<{
        ip: string;
        port: number;
        domain?: string;
        threatScore: number;
        severity: string;
        reason: string;
        recommendedRuleName: string;
        simulationDefault: boolean;
        requiresAuthorizationForRealFirewall: boolean;
      }>;
      maxThreatScore: number;
      suspiciousCount: number;
      evaluatedAt: string;
    }>('/network/evaluate', { connections }, 10000);
  }
  chatRag(message: string, incidentContext?: Record<string, unknown> | null) {
    return this.postJson<{
      answer: string;
      sources: string[];
      provider: string;
      llamaUsed?: boolean;
      llamaState?: string;
      retrievedChunks?: Array<{ source: string; excerpt: string }>;
      confidence: number;
    }>('/rag/chat', { message, incidentContext: incidentContext ?? null }, 35000);
  }
}
