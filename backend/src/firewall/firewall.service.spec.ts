import { ForbiddenException } from '@nestjs/common';
import { REAL_FIREWALL_CONFIRMATION_PHRASE } from './firewall.dto';
import { ensureSentraRuleName, isProtectedOrReservedIp, isSentraOwnedRuleName } from './firewall.provider';
import { FirewallService } from './firewall.service';

describe('FirewallService', () => {
  it('records block requests in simulation mode with incidentId', async () => {
    const createdRules: Record<string, unknown>[] = [];
    const rules = {
      findOne: jest.fn(() => ({ lean: async () => null })),
      create: jest.fn(async (doc) => {
        createdRules.push(doc);
        return doc;
      }),
    };
    const events = { create: jest.fn(async (doc) => ({ ...doc, toObject: () => doc })) };
    const config = { get: jest.fn(() => 'true') };
    const gateway = { emitEvent: jest.fn() };
    const service = new FirewallService(rules as never, events as never, config as never, gateway as never);

    const result = await service.block({
      ip: '198.51.100.44',
      port: 4444,
      reason: 'Simulated C2',
      incidentId: 'INC-TEST1234',
    });

    expect(result.simulation).toBe(true);
    expect(result.action).toBe('blocked');
    expect(result.incidentId).toBe('INC-TEST1234');
    expect(createdRules[0]?.incidentId).toBe('INC-TEST1234');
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

  it('refuses IPv4 and IPv6 private, loopback, multicast, broadcast, and reserved targets in live mode', async () => {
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

    const protectedIps = [
      '0.0.0.0',
      '127.0.0.1',
      '::1',
      '::',
      '10.0.0.5',
      '100.64.0.1',
      '172.16.5.4',
      '192.168.1.10',
      '169.254.1.2',
      '198.18.0.10',
      '224.0.0.1',
      '255.255.255.255',
      '192.0.2.15',
      '198.51.100.44',
      '203.0.113.77',
      'fc00::1',
      'fd12:3456::1',
      'fe80::1',
      'ff02::1',
    ];
    for (const ip of protectedIps) {
      expect(isProtectedOrReservedIp(ip).protected).toBe(true);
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

  it('prefixes non-Sentra rule names to enforce SentraBlock_/SentraAllow_ ownership', () => {
    const blockName = ensureSentraRuleName('SentraBlock', 'Core_Windows_Rule', '93.184.216.34', 443);
    const allowName = ensureSentraRuleName('SentraAllow', 'Trusted_Endpoint', '93.184.216.34', 443);
    expect(isSentraOwnedRuleName(blockName)).toBe(true);
    expect(isSentraOwnedRuleName(allowName)).toBe(true);
    expect(isSentraOwnedRuleName('Core_Windows_Rule')).toBe(false);
  });

  it('reports failed block operations accurately instead of logging blocked', async () => {
    const createdRules: Record<string, unknown>[] = [];
    const fakeLiveProvider = {
      mode: 'windows-defender-firewall-live',
      simulation: false,
      apiName: 'Windows Defender Firewall API (netsh advfirewall)',
      isAdministrator: jest.fn(async () => true),
      block: jest.fn(async () => ({
        simulation: false,
        provider: 'live',
        applied: false,
        ruleName: 'SentraBlock_93.184.216.34_443',
        detail: 'Readback verification failed',
      })),
      allow: jest.fn(),
      unblock: jest.fn(),
      verifyRuleExists: jest.fn(async () => false),
    };
    const rules = {
      findOne: jest.fn(() => ({ lean: async () => null })),
      create: jest.fn(async (doc) => {
        createdRules.push(doc);
        return doc;
      }),
    };
    const events = { create: jest.fn(async (doc) => ({ ...doc, toObject: () => doc })) };
    const config = { get: jest.fn((key: string) => (key === 'FIREWALL_SIMULATION' ? 'false' : 'true')) };
    const service = new FirewallService(rules as never, events as never, config as never, { emitEvent: jest.fn() } as never, fakeLiveProvider);

    const res = await service.block({
      ip: '93.184.216.34',
      port: 443,
      reason: 'Failure reporting test',
      incidentId: 'INC-FAIL0001',
      confirmRealFirewall: true,
      confirmationPhrase: REAL_FIREWALL_CONFIRMATION_PHRASE,
    });

    expect(res.action).toBe('failed');
    expect(res.incidentId).toBe('INC-FAIL0001');
    expect(createdRules[0]?.enabled).toBe(false);
    expect(createdRules[0]?.enforcementStatus).toBe('failed');
  });

  it('calls provider.verifyRuleExists in live mode and marks missing rules failed', async () => {
    const fakeLiveProvider = {
      mode: 'windows-defender-firewall-live',
      simulation: false,
      apiName: 'Windows Defender Firewall API (netsh advfirewall)',
      isAdministrator: jest.fn(async () => true),
      block: jest.fn(),
      allow: jest.fn(),
      unblock: jest.fn(),
      verifyRuleExists: jest.fn(async () => false),
    };
    const ruleDoc = {
      ruleId: 'FWR-LIVE1',
      name: 'Block 93.184.216.34',
      action: 'block',
      target: '93.184.216.34',
      port: 443,
      enabled: true,
      enforcementStatus: 'verified_live',
      incidentId: 'INC-LIVE1',
    };
    const rules = {
      findOne: jest.fn(() => ({ lean: async () => ruleDoc })),
      updateOne: jest.fn(async () => ({})),
    };
    const config = { get: jest.fn((key: string) => (key === 'FIREWALL_SIMULATION' ? 'false' : 'true')) };
    const service = new FirewallService(rules as never, {} as never, config as never, { emitEvent: jest.fn() } as never, fakeLiveProvider);

    const verification = await service.verifyRule('FWR-LIVE1');

    expect(fakeLiveProvider.verifyRuleExists).toHaveBeenCalledWith('SentraBlock_Block_93.184.216.34');
    expect(verification.providerVerified).toBe(false);
    expect(verification.enforcementStatus).toBe('failed');
    expect(rules.updateOne).toHaveBeenCalledWith({ ruleId: 'FWR-LIVE1' }, { enforcementStatus: 'failed' });
  });

  it('tracks partial failures during emergencyRollbackSentraRules', async () => {
    const fakeLiveProvider = {
      mode: 'windows-defender-firewall-live',
      simulation: false,
      apiName: 'Windows Defender Firewall API (netsh advfirewall)',
      isAdministrator: jest.fn(async () => true),
      block: jest.fn(),
      allow: jest.fn(),
      unblock: jest.fn()
        .mockResolvedValueOnce({ simulation: false, provider: 'live', applied: true, detail: 'removed' })
        .mockResolvedValueOnce({ simulation: false, provider: 'live', applied: false, detail: 'still present' }),
      verifyRuleExists: jest.fn(async () => true),
    };
    const rules = {
      find: jest.fn(() => ({
        lean: async () => [
          { ruleId: 'FWR-1', name: 'SentraBlock_one', action: 'block', target: '93.184.216.34', port: 443, enabled: true, incidentId: 'INC-1' },
          { ruleId: 'FWR-2', name: 'SentraBlock_two', action: 'block', target: '1.1.1.1', port: 443, enabled: true, incidentId: 'INC-2' },
        ],
      })),
      updateOne: jest.fn(async () => ({})),
    };
    const events = { create: jest.fn(async (doc) => ({ ...doc, toObject: () => doc })) };
    const config = { get: jest.fn((key: string) => (key === 'FIREWALL_SIMULATION' ? 'false' : 'true')) };
    const service = new FirewallService(rules as never, events as never, config as never, { emitEvent: jest.fn() } as never, fakeLiveProvider);

    const res = await service.emergencyRollbackSentraRules(
      { confirmRealFirewall: true, confirmationPhrase: REAL_FIREWALL_CONFIRMATION_PHRASE },
      'Admin',
    );

    expect(res.rolledBackCount).toBe(1);
    expect(res.ruleIds).toEqual(['FWR-1']);
    expect(res.failedRuleIds).toEqual(['FWR-2']);
  });
});
