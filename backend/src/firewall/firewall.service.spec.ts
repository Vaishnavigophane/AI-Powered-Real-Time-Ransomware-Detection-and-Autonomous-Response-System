import { FirewallService } from './firewall.service';

describe('FirewallService', () => {
  it('records block requests in simulation mode', async () => {
    const rules = {};
    const events = { create: jest.fn(async (doc) => ({ ...doc, toObject: () => doc })) };
    const config = { get: jest.fn(() => 'true') };
    const gateway = { emitEvent: jest.fn() };
    const service = new FirewallService(rules as never, events as never, config as never, gateway as never);

    const result = await service.block({ ip: '185.220.101.9', port: 443, reason: 'Known C2' });

    expect(result.simulation).toBe(true);
    expect(result.action).toBe('blocked');
    expect(gateway.emitEvent).toHaveBeenCalledWith('firewall:event', expect.any(Object));
  });
});
