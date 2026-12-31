import { SandboxService } from './sandbox.service';

describe('SandboxService', () => {
  it('executes an isolated local scenario and ingests detection, incident, recommendation, and response records', async () => {
    const runs = { create: jest.fn(async (doc) => ({ ...doc, toObject: () => doc })) };
    const events = { insertMany: jest.fn(async () => []) };
    const detections = { create: jest.fn(async (doc) => ({ ...doc, toObject: () => doc })) };
    const incidents = { create: jest.fn(async (doc) => ({ ...doc, toObject: () => doc })) };
    const explanations = { create: jest.fn(async (doc) => doc) };
    const logs = { create: jest.fn(async (doc) => doc) };
    const ai = {
      analyzeSandbox: jest.fn(async () => ({
        prediction: 'ransomware',
        modelScore: 0.91,
        scoreMeaning: 'transparent behavioral heuristic score',
        scoringMode: 'behavioral_heuristic',
        riskLevel: 'Ransomware Suspected',
        threatType: 'Ransomware encryption/exfiltration behavior (sandbox)',
        severity: 'critical',
        explanation: 'High-entropy writes and rapid extension changes detected.',
        contributingFeatures: [{ feature: 'extensionChangeCount', value: 6, impact: 0.22 }],
        firewallRecommendations: [
          {
            ip: '203.0.113.77',
            port: 8443,
            domain: 'c2-sim.example.test',
            threatScore: 0.85,
            severity: 'critical',
            reason: 'Simulated C2 beacon',
            recommendedRuleName: 'SentraAutoBlock_203_0_113_77_8443',
            simulationDefault: true,
            requiresAuthorizationForRealFirewall: true,
          },
        ],
        recommendedResponse: 'Simulate containment',
        modelVersion: 'sentra-sandbox-heuristic-v1',
        detectionTimestamp: new Date().toISOString(),
        provider: 'sentra-sandbox-behavioral-heuristic',
      })),
    };
    const firewall = { createRecommendation: jest.fn(async () => ({ recommendationId: 'FWRQ-1234' })) };
    const response = { execute: jest.fn(async () => ({ actionId: 'RA-1234' })) };
    const notifications = { create: jest.fn(async () => ({})) };
    const gateway = { emitEvent: jest.fn() };
    const config = { get: jest.fn(() => undefined) };

    const service = new SandboxService(
      runs as never,
      events as never,
      detections as never,
      incidents as never,
      explanations as never,
      logs as never,
      ai as never,
      firewall as never,
      response as never,
      notifications as never,
      gateway as never,
      config as never,
    );

    const outcome = await service.runScenario({ scenario: 'ransomware_encryption_sim', fileCount: 5, autoRespond: true });
    expect(outcome.run.isolation.passed).toBe(true);
    expect(outcome.run.isolation.hostNetworkSocketsOpened).toBe(0);
    expect(outcome.incidentId).toBeDefined();
    expect(outcome.recommendationIds).toEqual(['FWRQ-1234']);
    expect(outcome.responseActionIds.length).toBeGreaterThanOrEqual(3);
    expect(gateway.emitEvent).toHaveBeenCalledWith('sandbox:completed', expect.any(Object));
  });
});
