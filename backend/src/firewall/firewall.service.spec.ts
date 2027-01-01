import { ForbiddenException } from '@nestjs/common';
import { REAL_FIREWALL_CONFIRMATION_PHRASE } from './firewall.dto';
import { FirewallService } from './firewall.service';

describe('FirewallService', () => {
  it('records block requests in simulation mode', async () => {
    const rules = { findOne: jest.fn(() => ({ lean: async () => null })), create: jest.fn(async (doc) => doc) };
    const events = { create: jest.fn(async (doc) => ({ ...doc, toObject: () => doc })) };
    const config = { get: jest.fn(() => 'true') };
    const gateway = { emitEvent: jest.fn() };
    const service = new FirewallService(rules as never, events as never, config as never, gateway as never);

    const result = await service.block({ ip: '198.51.100.44', port: 4444, reason: 'Simulated C2' });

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

  it('refuses private, loopback, and reserved RFC 5737 targets in live mode', async () => {
    const fakeLiveProvider = {
      mode: 'windows-defender-firewall-live',
      simulation: false,
      apiName: 'Windows Defender Firewall API (netsh advfirewall)',
      isAdministrator: jest.fn(async () => true),
      block: jest.fn(async () => ({ simulation: false, provider: 'live', applied: true, detail: 'ok' })),
      allow: jest.fn(),
      unblock: jest.fn(),
      verifyRuleExists: jest.fn(async () => true),
    };
    const config = { get: jest.fn((key: string) => (key === 'FIREWALL_SIMULATION' ? 'false' : 'true')) };
    const service = new FirewallService({} as never, {} as never, config as never, { emitEvent: jest.fn() } as never, fakeLiveProvider);

    for (const ip of ['127.0.0.1', '192.168.1.10', '10.0.0.5', '203.0.113.77', '198.51.100.44']) {
      await expect(
        service.block({
          ip,
          port: 443,
          reason: 'Should be blocked by safeguard',
          confirmRealFirewall: true,
          confirmationPhrase: REAL_FIREWALL_CONFIRMATION_PHRASE,
        }),
      ).rejects.toThrow(ForbiddenException);
    }
    expect(fakeLiveProvider.block).not.toHaveBeenCalled();
  });

  it('requires explicit confirmation phrase in live Windows Defender Firewall mode', async () => {
    const fakeLiveProvider = {
      mode: 'windows-defender-firewall-live',
      simulation: false,
      apiName: 'Windows Defender Firewall API (netsh advfirewall)',
      isAdministrator: jest.fn(async () => true),
      block: jest.fn(async () => ({ simulation: false, provider: 'live', applied: true, detail: 'ok' })),
      allow: jest.fn(),
      unblock: jest.fn(),
      verifyRuleExists: jest.fn(async () => true),
    };
    const rules = { findOne: jest.fn(() => ({ lean: async () => null })), create: jest.fn(async (doc) => doc) };
    const events = { create: jest.fn(async (doc) => ({ ...doc, toObject: () => doc })) };
    const config = { get: jest.fn((key: string) => (key === 'FIREWALL_SIMULATION' ? 'false' : 'true')) };
    const service = new FirewallService(rules as never, events as never, config as never, { emitEvent: jest.fn() } as never, fakeLiveProvider);

    await expect(
      service.block({ ip: '93.184.216.34', port: 443, reason: 'Confirmation check' }),
    ).rejects.toThrow(ForbiddenException);

    const allowed = await service.block({
      ip: '93.184.216.34',
      port: 443,
      reason: 'Confirmation check (mocked provider)',
      confirmRealFirewall: true,
      confirmationPhrase: REAL_FIREWALL_CONFIRMATION_PHRASE,
    });
    expect(allowed.simulation).toBe(false);
    expect(fakeLiveProvider.block).toHaveBeenCalledTimes(1);
  });
});
