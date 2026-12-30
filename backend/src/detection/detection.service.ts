import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SecurityEventsGateway } from '../common/security-events.gateway';
import { PythonAiService } from '../python-ai/python-ai.service';
import { FirewallEvent } from '../schemas/firewall.schema';
import { Incident } from '../schemas/incident.schema';
import { ShapExplanation } from '../schemas/shap-explanation.schema';
import { SystemLog } from '../schemas/system-log.schema';
import { ThreatDetection } from '../schemas/threat-detection.schema';
import { AnalyzeBehaviorDto } from './detection.dto';
import { ResponseService } from '../response/response.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Settings } from '../schemas/settings.schema';

@Injectable()
export class DetectionService {
  constructor(
    @InjectModel(ThreatDetection.name) private readonly detections: Model<ThreatDetection>,
    @InjectModel(Incident.name) private readonly incidents: Model<Incident>,
    @InjectModel(ShapExplanation.name) private readonly explanations: Model<ShapExplanation>,
    @InjectModel(FirewallEvent.name) private readonly firewallEvents: Model<FirewallEvent>,
    @InjectModel(SystemLog.name) private readonly logs: Model<SystemLog>,
    @InjectModel(Settings.name) private readonly settings: Model<Settings>,
    private readonly ai: PythonAiService,
    private readonly gateway: SecurityEventsGateway,
    private readonly response: ResponseService,
    private readonly notifications: NotificationsService,
  ) {}

  findAll(query: { host?: string; severity?: string; limit?: number; offset?: number }) {
    const filter: Record<string, unknown> = {};
    if (query.severity) filter.severity = query.severity;
    if (query.host) filter.host = query.host;
    return this.detections.find(filter).sort({ timestamp: -1 }).skip(query.offset ?? 0).limit(query.limit ?? 100).lean();
  }

  async analyze(dto: AnalyzeBehaviorDto) {
    const result = await this.ai.analyze(dto);
    const detection = await this.detections.create({
      detectionId: `DET-${Date.now().toString().slice(-6)}`,
      host: dto.host,
      model: result.provider,
      prediction: result.prediction,
      modelScore: result.modelScore,
      scoreMeaning: result.scoreMeaning,
      riskLevel: result.riskLevel,
      modelVersion: result.modelVersion,
      detectionTimestamp: result.detectionTimestamp,
      threatType: result.threatType,
      severity: result.severity,
      features: dto,
      source: dto.source ?? 'backend',
      sourceType: dto.sourceType ?? 'real',
      contributingFeatures: result.contributingFeatures,
      recommendedResponse: result.recommendedResponse,
      timestamp: new Date().toISOString(),
    });
    this.gateway.emitEvent('threat:detected', detection.toObject());
    if (result.riskLevel === 'High Risk' || result.riskLevel === 'Ransomware Suspected') {
      await this.notifications.create('detection', `${result.riskLevel} behavior detected on ${dto.host}`, result.severity);
    }
    const policy = await this.settings.findOne({ key: 'global' }).select('autoResponseEnabled').lean();
    if (policy?.autoResponseEnabled && result.riskLevel === 'Ransomware Suspected' && (dto.sourceType === 'real' || dto.sourceType === 'simulation')) {
      await this.createSafeDecisionFlow(detection.toObject(), dto);
    }
    return detection;
  }

  private async createSafeDecisionFlow(detection: ThreatDetection, dto: AnalyzeBehaviorDto) {
    const now = new Date().toISOString();
    const suffix = Date.now().toString().slice(-5);
    const incident = await this.incidents.create({
      incidentId: `INC-${suffix}`,
      title: `${detection.threatType} on ${detection.host}`,
      description: `${dto.sourceType} telemetry from ${dto.source ?? 'endpoint'} was classified as ransomware suspected by ${detection.model}. Safe simulation records were created only in MongoDB.`,
      severity: detection.severity,
      status: 'active',
      threatType: detection.threatType,
      modelScore: detection.modelScore,
      riskLevel: detection.riskLevel,
      modelVersion: detection.modelVersion,
      source: dto.source ?? 'windows-endpoint-agent',
      sourceType: dto.sourceType ?? 'seed',
      detectedAt: now,
      updatedAt: now,
      affectedProcess: dto.processName,
      affectedHost: detection.host,
      networkIndicators: Array.isArray(dto.raw?.['networkIndicators'])
        ? (dto.raw['networkIndicators'] as Array<{ ip?: string }>).map((item) => item.ip).filter((ip): ip is string => !!ip)
        : [],
      timeline: [
        { time: now, message: 'Detection created from endpoint telemetry' },
        { time: now, message: 'Incident created for safe demo decision flow' },
      ],
      responseActions: ['Simulated firewall block', 'Simulated endpoint isolation notification'],
      assignedUser: 'Sentra Automation',
      notes: ['Firewall and autonomous response remain in simulation mode.'],
    });

    await this.explanations.create({
      incidentId: incident.incidentId,
      prediction: detection.threatType,
      features: detection.contributingFeatures.map((feature) => ({
        ...feature,
        shapValue: feature['impact'],
      })),
    });

    const destination = incident.networkIndicators[0] ?? 'unknown-destination';
    const firewall = await this.firewallEvents.create({
      eventId: `FW-${Date.now()}`,
      source: detection.host,
      destination,
      port: 443,
      action: 'blocked',
      reason: `Simulation: ${detection.threatType} threshold crossed`,
      simulation: true,
      timestamp: now,
    });

    try {
      await this.response.execute({
        incidentId: incident.incidentId,
        actionType: 'isolate_endpoint',
        target: detection.host,
        reason: `Simulation: model score ${detection.modelScore} (${detection.riskLevel})`,
      });
    } catch (error) {
      if (!(error instanceof ServiceUnavailableException)) throw error;
      await this.logs.create({
        category: 'response',
        severity: 'info',
        message: `Automatic response disabled for ${incident.incidentId}; analyst review required`,
        metadata: { incidentId: incident.incidentId, providerAvailable: false },
        timestamp: now,
      });
    }

    await this.logs.create({
      category: 'detection',
      severity: detection.severity,
      message: `Safe decision flow completed for ${incident.incidentId}`,
      metadata: { detectionId: detection.detectionId, sourceType: dto.sourceType },
      timestamp: now,
    });

    this.gateway.emitEvent('incident:created', incident.toObject());
    this.gateway.emitEvent('firewall:event', firewall.toObject());
  }
}
