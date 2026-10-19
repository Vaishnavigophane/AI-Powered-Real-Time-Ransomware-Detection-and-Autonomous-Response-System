import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Incident } from '../schemas/incident.schema';

export interface LlmService {
  answer(message: string, context: unknown): Promise<{ answer: string; sources: string[]; confidence: number }>;
}

export interface RagService {
  retrieve(message: string): Promise<string[]>;
}

export interface EmbeddingService {
  embed(text: string): Promise<number[]>;
}

export interface VectorStoreService {
  similaritySearch(vector: number[]): Promise<string[]>;
}

@Injectable()
export class AssistantService {
  constructor(
    @InjectModel(Incident.name) private readonly incidents: Model<Incident>,
    private readonly config: ConfigService,
  ) {}

  async chat(message: string, incidentId?: string) {
    const incident = incidentId
      ? await this.incidents.findOne({ incidentId }).lean()
      : await this.incidents.findOne().sort({ detectedAt: -1 }).lean();
    const lower = message.toLowerCase();
    const provider = this.config.get<string>('LLM_PROVIDER') ?? 'mock';

    let answer = 'I can help correlate incident, detection, firewall, response, and SHAP records once the RAG provider is configured.';
    if (incident && (lower.includes('why') || lower.includes('caused') || lower.includes('flagged'))) {
      answer = `The detection was driven by behavioral evidence on ${incident.affectedHost}: ${incident.threatType}, ${incident.confidence}% confidence, and response context from the incident timeline. This is a mock RAG answer until Llama 3.1 and FAISS are configured.`;
    } else if (incident && lower.includes('action')) {
      answer = `Recorded response actions include: ${incident.responseActions.join(', ') || 'no actions recorded yet'}. Simulation mode keeps endpoint and firewall state unchanged during development.`;
    }

    return {
      answer,
      sources: incident ? [`${incident.incidentId} incident record`, 'Response action log', 'SHAP explanation store'] : ['Sentra knowledge base stub'],
      confidence: provider === 'mock' ? 0.62 : 0.8,
      provider,
    };
  }
}
