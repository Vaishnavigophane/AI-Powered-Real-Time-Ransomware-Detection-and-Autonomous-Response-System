import { Injectable, ServiceUnavailableException } from '@nestjs/common';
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
    throw new ServiceUnavailableException('No stored explanation or trained AI explanation provider is available');
  }
}
