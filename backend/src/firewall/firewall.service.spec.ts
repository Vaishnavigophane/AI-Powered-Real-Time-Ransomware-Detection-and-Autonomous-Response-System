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

  it('fails closed when a real firewall provider is not configured', async () => {
    const events = { create: jest.fn() };
    const config = { get: jest.fn(() => 'false') };
    const service = new FirewallService({} as never, events as never, config as never, { emitEvent: jest.fn() } as never);

    expect(service.status()).toEqual({ enabled: false, mode: 'disabled-provider-not-configured', simulation: false });
    await expect(service.block({ ip: '127.0.0.1', port: 443, reason: 'Harmless provider check' })).rejects.toThrow('No real firewall provider is configured');
    expect(events.create).not.toHaveBeenCalled();
  });
});
