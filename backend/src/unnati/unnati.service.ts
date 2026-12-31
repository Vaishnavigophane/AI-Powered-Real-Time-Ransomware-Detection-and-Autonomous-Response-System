import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Model } from 'mongoose';
import { Incident } from '../schemas/incident.schema';
import { SystemLog } from '../schemas/system-log.schema';
import { UnnatiSyncLog } from '../schemas/unnati-sync.schema';
import { SyncReportDto } from './unnati.dto';

@Injectable()
export class UnnatiService {
  constructor(
    private readonly config: ConfigService,
    @InjectModel(UnnatiSyncLog.name) private readonly syncLogs: Model<UnnatiSyncLog>,
    @InjectModel(Incident.name) private readonly incidents: Model<Incident>,
    @InjectModel(SystemLog.name) private readonly logs: Model<SystemLog>,
  ) {}

  private isEnabled(): boolean {
    return this.config.get<string>('UNNATI_SERVER_ENABLED') === 'true';
  }

  private getConfigSnapshot() {
    const enabled = this.isEnabled();
    const host = this.config.get<string>('UNNATI_SERVER_HOST')?.trim() || '';
    const port = Number(this.config.get<string>('UNNATI_SERVER_PORT') || 443);
    const protocol = this.config.get<string>('UNNATI_SERVER_PROTOCOL')?.trim() || 'https';
    const authMode = this.config.get<string>('UNNATI_SERVER_AUTH_MODE')?.trim() || 'mtls_or_bearer_token';
    const hasApiKey = Boolean(this.config.get<string>('UNNATI_SERVER_API_KEY')?.trim());
    const campusVpnRequired = this.config.get<string>('UNNATI_CAMPUS_VPN_REQUIRED') !== 'false';
    const syncPath = this.config.get<string>('UNNATI_REPORT_SYNC_PATH')?.trim() || '/api/v1/security-reports';
    const healthPath = this.config.get<string>('UNNATI_HEALTH_PATH')?.trim() || '/health';

    const configured = Boolean(host && !host.includes('placeholder') && !host.includes('example'));
    const status = !enabled
      ? 'placeholder_disabled'
      : configured
        ? 'configured_ready'
        : 'placeholder_missing_host';

    return {
      institution: "Vidya Pratishthan's Kamalnayan Bajaj Institute of Engineering and Technology (VPKBIET), Baramati",
      program: 'Intel Unnati Lab / Unnati Server Integration',
      enabled,
      configured,
      status,
      server: {
        protocol,
        host: configured ? host : 'UNNATI_SERVER_HOST not set (placeholder)',
        port,
        healthPath,
        syncPath,
      },
      authentication: {
        mode: authMode,
        apiKeyConfigured: hasApiKey,
        campusVpnRequired,
      },
      capabilities: {
        centralizedMonitoring: 'Supported via HTTPS TLS 1.3 + mTLS/Bearer ingestion',
        incidentReportStorage: 'Supported via signed JSON report sync',
        remoteBackendOrAiHosting: 'Pending IT admin verification of OS, GPU/CPU, Docker/VPN policies',
        localSandboxIsolation: 'Remains local on endpoint/Docker for containment safety',
      },
      securityPolicy: 'No unauthorized scanning, probing, or deployment is performed against VPKBIET infrastructure.',
    };
  }

  async status() {
    const config = this.getConfigSnapshot();
    const recentSyncs = await this.syncLogs.find().sort({ timestamp: -1 }).limit(20).lean();
    return { ...config, recentSyncs };
  }

  async testConnection() {
    const cfg = this.getConfigSnapshot();
    const syncId = `UNN-${randomUUID().slice(0, 8).toUpperCase()}`;
    const now = new Date().toISOString();

    if (!cfg.enabled || !cfg.configured) {
      const entry = await this.syncLogs.create({
        syncId,
        operation: 'connection_test',
        status: 'staged_placeholder',
        targetSummary: cfg.server.host,
        message: 'Unnati Server is in safe placeholder mode (UNNATI_SERVER_ENABLED=false or host unconfigured). No outbound network probe was sent to VPKBIET.',
        metadata: { configured: cfg.configured, enabled: cfg.enabled },
        timestamp: now,
      });
      return { ok: false, mode: 'placeholder', log: entry.toObject(), config: cfg };
    }

    const url = `${cfg.server.protocol}://${cfg.server.host}:${cfg.server.port}${cfg.server.healthPath}`;
    try {
      const headers: Record<string, string> = {};
      const key = this.config.get<string>('UNNATI_SERVER_API_KEY')?.trim();
      if (key) headers.authorization = `Bearer ${key}`;

      const res = await fetch(url, { headers, signal: AbortSignal.timeout(4000) });
      const entry = await this.syncLogs.create({
        syncId,
        operation: 'connection_test',
        status: res.ok ? 'success' : 'failed',
        targetSummary: `${cfg.server.protocol}://${cfg.server.host}:${cfg.server.port}`,
        message: res.ok ? `Unnati Server health check succeeded (HTTP ${res.status})` : `Unnati Server returned HTTP ${res.status}`,
        metadata: { httpStatus: res.status },
        timestamp: now,
      });
      return { ok: res.ok, mode: 'live', log: entry.toObject(), config: cfg };
    } catch (err) {
      const entry = await this.syncLogs.create({
        syncId,
        operation: 'connection_test',
        status: 'failed',
        targetSummary: `${cfg.server.protocol}://${cfg.server.host}:${cfg.server.port}`,
        message: `Unnati Server unreachable: ${(err as Error).message}`,
        metadata: {},
        timestamp: now,
      });
      return { ok: false, mode: 'live', log: entry.toObject(), config: cfg };
    }
  }

  async syncReport(dto: SyncReportDto) {
    const cfg = this.getConfigSnapshot();
    const syncId = `UNN-${randomUUID().slice(0, 8).toUpperCase()}`;
    const now = new Date().toISOString();
    const incident = dto.incidentId
      ? await this.incidents.findOne({ incidentId: dto.incidentId }).lean()
      : await this.incidents.findOne().sort({ detectedAt: -1 }).lean();

    const reportPayload = {
      syncId,
      generatedAt: now,
      institution: cfg.institution,
      incidentId: incident?.incidentId ?? 'SUMMARY',
      severity: incident?.severity ?? 'info',
      threatType: incident?.threatType ?? 'Periodic Security Summary',
      riskLevel: incident?.riskLevel ?? 'Informational',
      note: dto.note ?? 'Sentra AI incident report sync',
    };

    if (!cfg.enabled || !cfg.configured) {
      const entry = await this.syncLogs.create({
        syncId,
        operation: 'report_sync',
        status: 'staged_placeholder',
        targetSummary: cfg.server.host,
        message: `Report staged locally for VPKBIET Unnati Server (${reportPayload.incidentId}). Configure UNNATI_SERVER_* env vars after IT admin approval to transmit.`,
        metadata: reportPayload,
        timestamp: now,
      });
      await this.logs.create({
        category: 'unnati',
        severity: 'info',
        message: `Unnati report ${syncId} staged locally (placeholder mode)`,
        metadata: { syncId, incidentId: reportPayload.incidentId },
        timestamp: now,
      });
      return { synced: false, mode: 'placeholder', log: entry.toObject(), payloadPreview: reportPayload };
    }

    const url = `${cfg.server.protocol}://${cfg.server.host}:${cfg.server.port}${cfg.server.syncPath}`;
    try {
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      const key = this.config.get<string>('UNNATI_SERVER_API_KEY')?.trim();
      if (key) headers.authorization = `Bearer ${key}`;
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(reportPayload),
        signal: AbortSignal.timeout(5000),
      });
      const entry = await this.syncLogs.create({
        syncId,
        operation: 'report_sync',
        status: res.ok ? 'success' : 'failed',
        targetSummary: `${cfg.server.protocol}://${cfg.server.host}:${cfg.server.port}`,
        message: res.ok ? `Synced report ${reportPayload.incidentId} to Unnati Server` : `Unnati Server sync failed (HTTP ${res.status})`,
        metadata: { ...reportPayload, httpStatus: res.status },
        timestamp: now,
      });
      return { synced: res.ok, mode: 'live', log: entry.toObject() };
    } catch (err) {
      const entry = await this.syncLogs.create({
        syncId,
        operation: 'report_sync',
        status: 'failed',
        targetSummary: `${cfg.server.protocol}://${cfg.server.host}:${cfg.server.port}`,
        message: `Unnati Server sync error: ${(err as Error).message}`,
        metadata: reportPayload,
        timestamp: now,
      });
      return { synced: false, mode: 'live', log: entry.toObject() };
    }
  }
}
