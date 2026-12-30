import { DetectionService } from './detection.service';

describe('DetectionService', () => {
  it('stores trained-model analysis results', async () => {
    const created: unknown[] = [];
    const model = { create: jest.fn(async (doc) => ({ ...doc, toObject: () => doc })) };
    const ai = {
      analyze: jest.fn(async () => ({
        prediction: 'ransomware',
        modelScore: 0.91,
        scoreMeaning: 'uncalibrated model score; not a probability',
        riskLevel: 'Ransomware Suspected',
        threatType: 'Ransomware behavior',
        severity: 'critical',
        contributingFeatures: [],
        recommendedResponse: 'Escalate for analyst review',
        modelVersion: 'sentra-ransomware-v1',
        detectionTimestamp: new Date().toISOString(),
        provider: 'sentra-sklearn-model',
      })),
    };
    const gateway = { emitEvent: jest.fn((event, payload) => created.push({ event, payload })) };
    const emptyModel = {} as never;
    const service = new DetectionService(
      model as never,
      emptyModel,
      emptyModel,
      emptyModel,
      emptyModel,
      emptyModel,
      { findOne: jest.fn(() => ({ select: jest.fn(() => ({ lean: jest.fn(async () => null) })) })) } as never,
      ai as never,
      gateway as never,
      { execute: jest.fn() } as never,
      { create: jest.fn() } as never,
    );

    const result = await service.analyze({
      host: 'FIN-WKS-014',
      fileCreationRate: 80,
      fileModificationRate: 100,
      fileDeletionRate: 12,
      processCreationCount: 3,
      processTerminationCount: 1,
      registryOperations: 20,
      networkConnections: 6,
      dnsRequests: 14,
      suspiciousApiCalls: 10,
    });

    expect(result.prediction).toBe('ransomware');
    expect(model.create).toHaveBeenCalled();
    expect(gateway.emitEvent).toHaveBeenCalledWith('threat:detected', expect.any(Object));
  });
});
