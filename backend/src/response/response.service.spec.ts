import { ResponseService } from './response.service';
import { DisabledResponseProvider, SimulationResponseProvider } from './response.provider';

describe('ResponseService', () => {
  it('simulates autonomous response execution', async () => {
    const actions = { create: jest.fn(async (doc) => ({ ...doc, toObject: () => doc })) };
    const gateway = { emitEvent: jest.fn() };
    const service = new ResponseService(actions as never, new SimulationResponseProvider(), gateway as never);

    const result = await service.execute({ incidentId: 'INC-4471', actionType: 'isolate_endpoint', target: 'FIN-WKS-014', reason: 'Critical ransomware confidence' });

    expect(result.status).toBe('success');
    expect(result.simulation).toBe(true);
    expect(result.result).toContain('No endpoint, file, process, or firewall state was changed');
  });

  it('does not record success when the real provider is unavailable', async () => {
    const actions = { create: jest.fn() };
    const service = new ResponseService(actions as never, new DisabledResponseProvider(), { emitEvent: jest.fn() } as never);

    await expect(service.execute({
      incidentId: 'INC-QA', actionType: 'isolate_endpoint', target: 'localhost', reason: 'Harmless provider check',
    })).rejects.toThrow('No real response provider is configured');
    expect(actions.create).not.toHaveBeenCalled();
  });
});
