import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { FirewallEvent } from '../schemas/firewall.schema';
import { Incident } from '../schemas/incident.schema';
import { ResponseAction } from '../schemas/response-action.schema';
import { SecurityEvent } from '../schemas/security-event.schema';
import { ThreatDetection } from '../schemas/threat-detection.schema';

@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(Incident.name) private readonly incidents: Model<Incident>,
    @InjectModel(SecurityEvent.name) private readonly events: Model<SecurityEvent>,
    @InjectModel(ThreatDetection.name) private readonly detections: Model<ThreatDetection>,
    @InjectModel(FirewallEvent.name) private readonly firewallEvents: Model<FirewallEvent>,
    @InjectModel(ResponseAction.name) private readonly actions: Model<ResponseAction>,
    private readonly config: ConfigService,
  ) {}

  async summary() {
    const [
      totalThreats,
      activeIncidents,
      criticalThreats,
      blockedThreats,
      verifiedLiveBlocks,
      simulatedBlocks,
      quarantinedFiles,
      autonomousActions,
      executedLiveActions,
      simulatedActions,
      fileEvents,
    ] = await Promise.all([
      this.detections.countDocuments(),
      this.incidents.countDocuments({ status: { $in: ['active', 'investigating'] } }),
      this.incidents.countDocuments({ severity: 'critical' }),
      this.firewallEvents.countDocuments({ action: 'blocked' }),
      this.firewallEvents.countDocuments({ action: 'blocked', simulation: false }),
      this.firewallEvents.countDocuments({ action: 'blocked', simulation: true }),
      this.actions.countDocuments({ actionType: 'quarantine_file' }),
      this.actions.countDocuments(),
      this.actions.countDocuments({ simulation: false }),
      this.actions.countDocuments({ simulation: true }),
      this.events.countDocuments({ eventType: { $regex: '^file_' } }),
    ]);

    return {
      totalThreats,
      activeIncidents,
      criticalThreats,
      blockedThreats,
      verifiedLiveBlocks,
      simulatedBlocks,
      quarantinedFiles,
      autonomousActions,
      executedLiveActions,
      simulatedActions,
      fileEvents,
      systemStatus: await this.systemStatus(),
    };
  }

  async threatStatistics() {
    const raw = await this.events.aggregate([
      { $match: { timestamp: { $type: 'string', $regex: '^\\d{4}-\\d{2}-\\d{2}T\\d{2}' } } },
      { $group: { _id: { $substr: ['$timestamp', 11, 2] }, events: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);
    return raw.map((item) => ({ time: `${item._id}:00`, events: item.events }));
  }

  recentIncidents() {
    return this.incidents.find().sort({ detectedAt: -1 }).limit(5).lean();
  }

  async severityDistribution() {
    return this.incidents.aggregate([{ $group: { _id: '$severity', count: { $sum: 1 } } }, { $sort: { count: -1 } }]);
  }

  recentEvents() {
    return this.events.find().sort({ timestamp: -1 }).limit(10).lean();
  }

  async systemStatus() {
    const fwSim = this.config.get<string>('FIREWALL_SIMULATION') !== 'false';
    const fwLive = !fwSim && this.config.get<string>('FIREWALL_ENABLE_REAL') === 'true';
    const respSim = this.config.get<string>('RESPONSE_SIMULATION') !== 'false';
    const aiUrl = this.config.get<string>('AI_ENGINE_URL');

    let aiDetectionModel = 'Model unavailable';
    let vectorDatabase = 'Disconnected';
    if (aiUrl && typeof fetch === 'function') {
      try {
        const res = await fetch(`${aiUrl}/health`, { signal: AbortSignal.timeout(2000) });
        if (res.ok) {
          const body = (await res.json()) as Record<string, unknown>;
          const parts: string[] = [];
          if (body.pytorchModelReady) parts.push('PyTorch MLP');
          if (body.mlranModelReady) parts.push('Scikit-learn ExtraTrees');
          aiDetectionModel = parts.length ? `Ready (${parts.join(' + ')})` : 'Live behavioral engine only';
          vectorDatabase = body.faissReady
            ? (body.llamaAvailable ? 'FAISS + Llama 3.1 online' : 'FAISS ready (Llama offline)')
            : 'Unavailable';
        } else {
          aiDetectionModel = 'AI engine unhealthy';
        }
      } catch {
        aiDetectionModel = 'AI engine unreachable';
      }
    }

    return {
      monitoringEngine: 'Active',
      aiDetectionModel,
      firewall: fwLive ? 'Windows Defender Firewall (live)' : fwSim ? 'Simulation mode' : 'Disabled (unconfigured)',
      autonomousResponse: respSim ? 'Simulation mode' : 'Disabled (no live provider)',
      vectorDatabase,
      timestamp: new Date().toISOString(),
    };
  }

  async responseStatistics() {
    const [success, pending, pendingAuthorization, failed, rejected] = await Promise.all([
      this.actions.countDocuments({ status: 'success' }),
      this.actions.countDocuments({ status: 'pending' }),
      this.actions.countDocuments({ status: 'pending_authorization' }),
      this.actions.countDocuments({ status: 'failed' }),
      this.actions.countDocuments({ status: 'rejected' }),
    ]);
    return { success, pending, pendingAuthorization, failed, rejected };
  }
}
