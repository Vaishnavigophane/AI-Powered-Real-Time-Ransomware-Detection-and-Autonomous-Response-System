import { ResponseService } from './response.service';

describe('ResponseService', () => {
  it('simulates autonomous response execution', async () => {
    const actions = { create: jest.fn(async (doc) => ({ ...doc, toObject: () => doc })) };
    const config = { get: jest.fn(() => 'true') };
    const gateway = { emitEvent: jest.fn() };
    const service = new ResponseService(actions as never, config as never, gateway as never);

    const result = await service.execute({ incidentId: 'INC-4471', actionType: 'isolate_endpoint', target: 'FIN-WKS-014', reason: 'Critical ransomware confidence' });

    expect(result.status).toBe('success');
    expect(result.simulation).toBe(true);
    expect(result.result).toContain('No endpoint state was changed');
  });
});
