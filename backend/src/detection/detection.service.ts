import { Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Model } from 'mongoose';
import { SecurityEventsGateway } from '../common/security-events.gateway';
import { FirewallService } from '../firewall/firewall.service';
import { PythonAiService } from '../python-ai/python-ai.service';
import { FirewallEvent, FirewallRule } from '../schemas/firewall.schema';
import { Incident } from '../schemas/incident.schema';
import { ShapExplanation } from '../schemas/shap-explanation.schema';
import { SystemLog } from '../schemas/system-log.schema';
import { ThreatDetection } from '../schemas/threat-detection.schema';
import { AnalyzeBehaviorDto, AnalyzeMlranDto } from './detection.dto';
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
    @InjectModel(FirewallRule.name) private readonly firewallRules: Model<FirewallRule>,
    @InjectModel(SystemLog.name) private readonly logs: Model<SystemLog>,
    @InjectModel(Settings.name) private readonly settings: Model<Settings>,
    private readonly ai: PythonAiService,
    private readonly gateway: SecurityEventsGateway,
    private readonly response: ResponseService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly firewallService?: FirewallService,
  ) {}

  private shortId(prefix: string) {
    return `${prefix}-${randomUUID().slice(0, 8).toUpperCase()}`;
  }

  findAll(query: { host?: string; severity?: string; limit?: number; offset?: number }) {
    const filter: Record<string, unknown> = {};
    if (query.severity) filter.severity = query.severity;
    if (query.host) filter.host = query.host;
    return this.detections.find(filter).sort({ timestamp: -1 }).skip(query.offset ?? 0).limit(query.limit ?? 100).lean();
  }

  getMlranInfo() {
    return this.ai.getMlranInfo();
  }

  getMlranSamples() {
    return this.ai.getMlranSamples();
  }

  getPytorchInfo() {
    return this.ai.getPytorchInfo();
  }

  async analyzeMlran(dto: AnalyzeMlranDto) {
    const payload = {
      sampleId: dto.sampleId,
      host: dto.host,
      features: dto.features,
    };
    const result = dto.engine === 'pytorch'
      ? await this.ai.analyzePytorch(payload)
      : await this.ai.analyzeMlran(payload);
    const host = dto.host || result.host || (dto.sampleId ? `MLRAN-SANDBOX-${dto.sampleId}` : 'MLRAN-ANALYSIS');
    const sourceType = dto.sourceType ?? 'real';
    const detection = await this.detections.create({
      detectionId: this.shortId('DET'),
      host,
      model: result.provider,
      prediction: result.prediction,
      modelScore: result.modelScore,
      scoreMeaning: result.scoreMeaning,
      riskLevel: result.riskLevel,
      modelVersion: result.modelVersion,
      detectionTimestamp: result.detectionTimestamp,
      threatType: result.threatType,
      severity: result.severity,
      features: {
        dataset: 'MLRan (Zenodo 23403681)',
        featureVersion: result.featureVersion,
        sampleId: dto.sampleId,
        sampleMetadata: result.sampleMetadata ?? undefined,
        categoryBreakdown: result.categoryBreakdown ?? {},
        activeFeatureCount: result.activeFeatureCount ?? 0,
        totalFeatureCount: result.totalFeatureCount ?? 483,
      },
      source: 'mlran-ai-engine',
      sourceType,
      contributingFeatures: result.contributingFeatures,
      recommendedResponse: result.recommendedResponse,
      timestamp: new Date().toISOString(),
    });
    const detectionObj = detection.toObject();
    this.gateway.emitEvent('threat:detected', detectionObj);

    const highRisk = result.riskLevel === 'High Risk' || result.riskLevel === 'Ransomware Suspected';
    if (highRisk) {
      await this.notifications.create('detection', `${result.riskLevel}: ${result.threatType} on ${host}`, result.severity);
    }

    const policy = await this.settings.findOne({ key: 'global' }).select('autoResponseEnabled').lean();
    const shouldRespond = highRisk && (dto.triggerAutonomousResponse === true || Boolean(policy?.autoResponseEnabled));
    let autonomousOutcome: Record<string, unknown> | null = null;
    if (shouldRespond) {
      autonomousOutcome = await this.createSafeDecisionFlow(detectionObj, {
        host,
        source: 'mlran-ai-engine',
        sourceType,
        processName: (result.sampleMetadata?.['family'] as string | undefined)
          ? `mlran_${String(result.sampleMetadata?.['family']).replace(/\s+/g, '_').toLowerCase()}.sample`
          : undefined,
        raw: {
          networkIndicators: [],
          sampleMetadata: result.sampleMetadata ?? null,
        },
      });
    }

    return {
      detection: detectionObj,
      analysis: result,
      autonomousOutcome,
    };
  }

  async analyze(dto: AnalyzeBehaviorDto) {
    const result = await this.ai.analyze(dto);
    const detection = await this.detections.create({
      detectionId: this.shortId('DET'),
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
    const detectionObj = detection.toObject();
    this.gateway.emitEvent('threat:detected', detectionObj);
    if (result.riskLevel === 'High Risk' || result.riskLevel === 'Ransomware Suspected' || result.riskLevel === 'Critical Threat') {
      await this.notifications.create('detection', `${result.riskLevel} behavior detected on ${dto.host}`, result.severity);
    }
    const policy = await this.settings.findOne({ key: 'global' }).select('autoResponseEnabled').lean();
    if (
      policy?.autoResponseEnabled &&
      (result.riskLevel === 'Ransomware Suspected' || result.riskLevel === 'Critical Threat' || result.riskLevel === 'High Risk') &&
      (dto.sourceType === 'real' || dto.sourceType === 'simulation')
    ) {
      await this.createSafeDecisionFlow(detectionObj, dto);
    }
    return detection;
  }

  private async createSafeDecisionFlow(detection: ThreatDetection, dto: Partial<AnalyzeBehaviorDto> & { host: string }) {
    const now = new Date().toISOString();
    const indicators = Array.isArray(dto.raw?.['networkIndicators'])
      ? (dto.raw['networkIndicators'] as Array<{ ip?: string }>).map((item) => item.ip).filter((ip): ip is string => !!ip)
      : [];
    const destination = indicators[0] ?? detection.host;

    // Deduplicate repeated high-risk/critical detections for the same host + threatType within 60s
    const cooldownIso = new Date(Date.now() - 60_000).toISOString();
    if (typeof this.incidents?.findOne === 'function') {
      const recentIncident = await this.incidents.findOne({
        affectedHost: detection.host,
        threatType: detection.threatType,
        detectedAt: { $gte: cooldownIso },
      }).lean();
      if (recentIncident) {
        await this.incidents.updateOne(
          { incidentId: recentIncident.incidentId },
          {
            $set: { updatedAt: now },
            $push: { timeline: { time: now, message: `Correlated repeat detection ${detection.detectionId} (score ${detection.modelScore ?? 'n/a'})` } },
          },
        );
        return {
          incident: recentIncident,
          deduplicated: true,
          firewallRecommendation: null,
          firewallRule: null,
          firewallEvent: null,
          responseAction: null,
        };
      }
    }

    const incident = await this.incidents.create({
      incidentId: this.shortId('INC'),
      title: `${detection.threatType} on ${detection.host}`,
      description: `${dto.sourceType ?? 'real'} telemetry from ${dto.source ?? 'endpoint'} was classified as ${detection.riskLevel} by ${detection.modelVersion ?? detection.model}. Safe simulation records were created only in MongoDB.`,
      severity: detection.severity,
      status: 'contained',
      threatType: detection.threatType,
      confidence: detection.modelScore !== undefined ? Math.round(detection.modelScore * 100) : undefined,
      modelScore: detection.modelScore,
      riskLevel: detection.riskLevel,
      modelVersion: detection.modelVersion,
      source: dto.source ?? 'windows-endpoint-agent',
      sourceType: dto.sourceType ?? 'real',
      detectedAt: now,
      updatedAt: now,
      affectedProcess: dto.processName,
      affectedHost: detection.host,
      networkIndicators: indicators,
      timeline: [
        { time: now, message: `Detection created by ${detection.modelVersion ?? detection.model} (score ${detection.modelScore ?? 'n/a'})` },
        { time: now, message: 'Incident escalated automatically by Sentra policy' },
        { time: now, message: `Simulated firewall block recorded for ${destination}` },
        { time: now, message: `Simulated endpoint isolation recorded for ${detection.host}` },
      ],
      responseActions: ['Simulated firewall block rule created', 'Simulated endpoint isolation recorded'],
      assignedUser: 'Sentra Automation',
      notes: ['Firewall and autonomous response executed in safe simulation mode. No real host files or Windows Defender Firewall rules were altered.'],
    });

    await this.explanations.create({
      incidentId: incident.incidentId,
      prediction: detection.threatType,
      features: detection.contributingFeatures.map((feature) => ({
        ...feature,
        shapValue: feature['shapValue'] ?? feature['impact'],
      })),
    });

    // Ensure a simulated firewall block rule exists only when a verified network indicator IP is present
    let createdRule: Record<string, unknown> | null = null;
    if (indicators.length > 0 && this.firewallRules && typeof this.firewallRules.findOne === 'function') {
      const existingRule = await this.firewallRules.findOne({ target: destination, action: 'block', enabled: true }).lean();
      if (!existingRule) {
        const rule = await this.firewallRules.create({
          ruleId: this.shortId('FWR'),
          name: `Auto-block ${destination}`,
          action: 'block',
          target: destination,
          enabled: true,
          incidentId: incident.incidentId,
          reason: `Simulation auto-block triggered by ${incident.incidentId} (${detection.threatType})`,
        });
        createdRule = rule.toObject() as unknown as Record<string, unknown>;
      }
    }

    // Create a traceable FirewallRecommendation linked to this Incident only when a real indicator IP exists
    let createdRecommendation: Record<string, unknown> | null = null;
    if (indicators.length > 0 && this.firewallService) {
      const recPort = Number(
        (Array.isArray(dto.raw?.['networkIndicators'])
          ? (dto.raw['networkIndicators'] as Array<{ port?: number }>)[0]?.port
          : undefined) ?? 443,
      );
      const savedRec = await this.firewallService.createRecommendation({
        ip: destination,
        port: recPort,
        threatScore: detection.modelScore ?? 0.85,
        severity: detection.severity,
        reason: `Generated from ${detection.detectionId} (${detection.riskLevel}): ${detection.threatType}`,
        recommendedRuleName: `SentraBlock_${destination.replace(/[^A-Za-z0-9_.-]/g, '_')}_${recPort}`,
        incidentId: incident.incidentId,
      });
      if (savedRec) {
        createdRecommendation = savedRec as unknown as Record<string, unknown>;
      }
    }

    let firewallObj: Record<string, unknown> | null = null;
    if (indicators.length > 0) {
      const firewall = await this.firewallEvents.create({
        eventId: this.shortId('FW'),
        source: detection.host,
        destination,
        port: 443,
        action: 'blocked',
        reason: `Simulation: ${detection.threatType} threshold crossed (${incident.incidentId})`,
        simulation: true,
        incidentId: incident.incidentId,
        timestamp: now,
      });
      firewallObj = firewall.toObject() as unknown as Record<string, unknown>;
    }

    let responseAction: Record<string, unknown> | null = null;
    try {
      const executed = await this.response.execute({
        incidentId: incident.incidentId,
        actionType: 'isolate_endpoint',
        target: detection.host,
        reason: `Simulation: model score ${detection.modelScore} (${detection.riskLevel})`,
      });
      responseAction = typeof (executed as { toObject?: () => Record<string, unknown> }).toObject === 'function'
        ? (executed as { toObject: () => Record<string, unknown> }).toObject()
        : (executed as unknown as Record<string, unknown>);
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
      message: `Safe autonomous response flow completed for ${incident.incidentId}`,
      metadata: { detectionId: detection.detectionId, sourceType: dto.sourceType, blockedTarget: destination },
      timestamp: now,
    });

    const incidentObj = incident.toObject();
    this.gateway.emitEvent('incident:created', incidentObj);
    if (firewallObj) {
      this.gateway.emitEvent('firewall:event', firewallObj);
    }

    return {
      incident: incidentObj,
      firewallRecommendation: createdRecommendation,
      firewallRule: createdRule,
      firewallEvent: firewallObj,
      responseAction,
    };
  }
}
