import { Injectable } from '@nestjs/common';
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
  ) {}

  async summary() {
    const [totalThreats, activeIncidents, criticalThreats, blockedThreats, quarantinedFiles, autonomousActions] = await Promise.all([
      this.detections.countDocuments(),
      this.incidents.countDocuments({ status: { $in: ['active', 'investigating'] } }),
      this.incidents.countDocuments({ severity: 'critical' }),
      this.firewallEvents.countDocuments({ action: 'blocked' }),
      this.actions.countDocuments({ actionType: 'quarantine_file' }),
      this.actions.countDocuments(),
    ]);

    return {
      totalThreats,
      activeIncidents,
      criticalThreats,
      blockedThreats,
      quarantinedFiles,
      autonomousActions,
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
    return {
      monitoringEngine: 'Active',
      aiDetectionModel: 'Check system health for model readiness',
      firewall: 'Simulation provider',
      autonomousResponse: 'Simulation provider',
      vectorDatabase: 'Not configured',
      timestamp: new Date().toISOString(),
    };
  }

  async responseStatistics() {
    const [success, pending, failed] = await Promise.all([
      this.actions.countDocuments({ status: 'success' }),
      this.actions.countDocuments({ status: 'pending' }),
      this.actions.countDocuments({ status: 'failed' }),
    ]);
    return { success, pending, failed };
  }
}
