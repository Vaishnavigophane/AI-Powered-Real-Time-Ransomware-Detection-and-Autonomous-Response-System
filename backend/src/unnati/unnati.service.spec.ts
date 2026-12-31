import { UnnatiService } from './unnati.service';

describe('UnnatiService', () => {
  it('stays in safe placeholder mode when UNNATI_SERVER_ENABLED is false', async () => {
    const config = { get: jest.fn(() => undefined) };
    const syncLogs = {
      find: jest.fn(() => ({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) })),
      create: jest.fn(async (doc) => ({ ...doc, toObject: () => doc })),
    };
    const incidents = { findOne: jest.fn(() => ({ sort: () => ({ lean: async () => null }) })) };
    const logs = { create: jest.fn(async (doc) => doc) };

    const service = new UnnatiService(config as never, syncLogs as never, incidents as never, logs as never);
    const status = await service.status();
    expect(status.status).toBe('placeholder_disabled');
    expect(status.enabled).toBe(false);

    const testRes = await service.testConnection();
    expect(testRes.ok).toBe(false);
    expect(testRes.mode).toBe('placeholder');
    expect(testRes.log.status).toBe('staged_placeholder');

    const syncRes = await service.syncReport({ note: 'Unit test' });
    expect(syncRes.synced).toBe(false);
    expect(syncRes.mode).toBe('placeholder');
  });
});
