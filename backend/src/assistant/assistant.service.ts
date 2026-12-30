import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PythonAiService } from '../python-ai/python-ai.service';
import { Incident } from '../schemas/incident.schema';
import { ResponseAction } from '../schemas/response-action.schema';
import { ShapExplanation } from '../schemas/shap-explanation.schema';

@Injectable()
export class AssistantService {
  constructor(
    @InjectModel(Incident.name) private readonly incidents: Model<Incident>,
    @InjectModel(ShapExplanation.name) private readonly explanations: Model<ShapExplanation>,
    @InjectModel(ResponseAction.name) private readonly actions: Model<ResponseAction>,
    private readonly ai: PythonAiService,
  ) {}

  async status() {
    try {
      return await this.ai.getRagStatus();
    } catch {
      return {
        langchain: false,
        faiss: false,
        llamaAvailable: false,
        llamaState: 'ai_engine_unreachable',
      };
    }
  }

  async chat(message: string, incidentId?: string) {
    const incident = incidentId
      ? await this.incidents.findOne({ incidentId }).lean()
      : await this.incidents.findOne().sort({ detectedAt: -1 }).lean();

    let incidentContext: Record<string, unknown> | null = null;
    if (incident) {
      const [shap, linkedActions] = await Promise.all([
        this.explanations.findOne({ incidentId: incident.incidentId }).lean(),
        this.actions.find({ incidentId: incident.incidentId }).sort({ startedAt: -1 }).lean(),
      ]);
      const topFeatures = (shap?.features ?? [])
        .slice(0, 4)
        .map((f) => String(f['feature'] ?? 'unknown'))
        .join(', ');
      const actionSummary = linkedActions.length
        ? linkedActions
            .map((a) => `${a.actionType.replaceAll('_', ' ')} on ${a.target} (${a.status}${a.simulation ? ', sim' : ''})`)
            .join('; ')
        : incident.responseActions.join(', ') || 'none recorded';
      incidentContext = {
        incidentId: incident.incidentId,
        title: incident.title,
        affectedHost: incident.affectedHost,
        severity: incident.severity,
        status: incident.status,
        threatType: incident.threatType,
        modelScore:
          incident.modelScore !== undefined
            ? `${(incident.modelScore * 100).toFixed(1)}%`
            : incident.confidence !== undefined
              ? `${incident.confidence}%`
              : 'n/a',
        topFeatures,
        responseActions: actionSummary,
      };
    }

    try {
      const rag = await this.ai.chatRag(message, incidentContext);
      const extraSources = incidentContext ? [`${String(incidentContext.incidentId)} incident record`] : [];
      return {
        answer: rag.answer,
        sources: Array.from(new Set([...extraSources, ...(rag.sources ?? [])])),
        confidence: rag.confidence,
        provider: rag.provider,
        llamaUsed: rag.llamaUsed ?? false,
        llamaState: rag.llamaState,
        retrievedChunks: rag.retrievedChunks ?? [],
      };
    } catch {
      return {
        answer: incidentContext
          ? `Incident ${String(incidentContext.incidentId)} (${String(incidentContext.affectedHost)}): ${String(incidentContext.threatType)}, score ${String(incidentContext.modelScore)}, SHAP: ${String(incidentContext.topFeatures || 'n/a')}. AI RAG engine is currently unreachable.`
          : 'The LangChain + FAISS RAG service is currently unreachable.',
        sources: incidentContext ? [`${String(incidentContext.incidentId)} incident record`] : ['Sentra backend'],
        confidence: 0.5,
        provider: 'backend-fallback (ai-engine offline)',
        llamaUsed: false,
      };
    }
  }
}
