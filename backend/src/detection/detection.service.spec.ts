import { DetectionService } from './detection.service';

describe('DetectionService', () => {
  it('stores mock AI analysis results', async () => {
    const created: unknown[] = [];
    const model = { create: jest.fn(async (doc) => ({ ...doc, toObject: () => doc })) };
    const ai = {
      analyze: jest.fn(async () => ({
        prediction: 'ransomware',
        probability: 0.91,
        confidence: 91,
        threatType: 'Ransomware behavior',
        severity: 'critical',
        contributingFeatures: [],
        recommendedResponse: 'Isolate host',
        provider: 'mock',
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
      ai as never,
      gateway as never,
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
