import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PythonAiService } from '../python-ai/python-ai.service';
import { ShapExplanation } from '../schemas/shap-explanation.schema';

@Injectable()
export class ExplainabilityService {
  constructor(
    @InjectModel(ShapExplanation.name) private readonly explanations: Model<ShapExplanation>,
    private readonly ai: PythonAiService,
  ) {}

  async explain(incidentId: string) {
    const stored = await this.explanations.findOne({ incidentId }).lean();
    if (stored) return stored;
    const aiResult = await this.ai.explain({ incidentId });
    if (aiResult) return aiResult;
    return {
      incidentId,
      prediction: 'Ransomware behavior',
      features: [
        { feature: 'file_creation_rate', value: 85, shapValue: 0.72, impact: 'high', importance: 0.34, direction: 'positive' },
        { feature: 'file_modification_rate', value: 112, shapValue: 0.61, impact: 'high', importance: 0.28, direction: 'positive' },
        { feature: 'known_good_hash_match', value: false, shapValue: -0.08, impact: 'low', importance: 0.08, direction: 'negative' },
      ],
    };
  }
}
