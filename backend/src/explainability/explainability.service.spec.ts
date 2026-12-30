import { ExplainabilityService } from './explainability.service';

describe('ExplainabilityService', () => {
  it('does not invent an explanation when none is stored or available', async () => {
    const { ServiceUnavailableException } = await import('@nestjs/common');
    const model = { findOne: jest.fn(() => ({ lean: jest.fn(async () => null) })) };
    const ai = { explain: jest.fn(async () => null) };
    const service = new ExplainabilityService(model as never, ai as never);

    await expect(service.explain('INC-4471')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
