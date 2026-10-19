import { ExplainabilityService } from './explainability.service';

describe('ExplainabilityService', () => {
  it('returns a SHAP-compatible fallback explanation', async () => {
    const model = { findOne: jest.fn(() => ({ lean: jest.fn(async () => null) })) };
    const ai = { explain: jest.fn(async () => null) };
    const service = new ExplainabilityService(model as never, ai as never);

    const result = await service.explain('INC-4471');

    expect(result.incidentId).toBe('INC-4471');
    expect(result.features[0]).toHaveProperty('shapValue');
  });
});
