import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Model } from 'mongoose';
import { AppModule } from './app.module';
import { Role } from './common/enums';
import { FirewallEvent, FirewallRule } from './schemas/firewall.schema';
import { Incident } from './schemas/incident.schema';
import { Notification } from './schemas/notification.schema';
import { ResponseAction } from './schemas/response-action.schema';
import { SecurityEvent } from './schemas/security-event.schema';
import { Settings } from './schemas/settings.schema';
import { ShapExplanation } from './schemas/shap-explanation.schema';
import { SystemLog } from './schemas/system-log.schema';
import { ThreatDetection } from './schemas/threat-detection.schema';
import { User } from './schemas/user.schema';

async function seedUpsert<T>(model: Model<T>, docs: Array<Record<string, unknown>>) {
  const identityFields = ['username', 'incidentId', 'eventId', 'detectionId', 'ruleId', 'actionId', 'notificationId', 'key'];
  for (const doc of docs) {
    const identityField = identityFields.find((field) => doc[field] !== undefined);
    const identity = identityField
      ? { [identityField]: doc[identityField] }
      : { category: doc.category, message: doc.message };
    await model.updateOne(identity, { $setOnInsert: doc }, { upsert: true, timestamps: false });
  }
}

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const users = app.get<Model<User>>(getModelToken(User.name));
  const incidents = app.get<Model<Incident>>(getModelToken(Incident.name));
  const events = app.get<Model<SecurityEvent>>(getModelToken(SecurityEvent.name));
  const detections = app.get<Model<ThreatDetection>>(getModelToken(ThreatDetection.name));
  const rules = app.get<Model<FirewallRule>>(getModelToken(FirewallRule.name));
  const firewallEvents = app.get<Model<FirewallEvent>>(getModelToken(FirewallEvent.name));
  const actions = app.get<Model<ResponseAction>>(getModelToken(ResponseAction.name));
  const shap = app.get<Model<ShapExplanation>>(getModelToken(ShapExplanation.name));
  const notifications = app.get<Model<Notification>>(getModelToken(Notification.name));
  const logs = app.get<Model<SystemLog>>(getModelToken(SystemLog.name));
  const settings = app.get<Model<Settings>>(getModelToken(Settings.name));

  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD;
  if (adminPassword && process.env.INITIAL_ADMIN_USERNAME && process.env.INITIAL_ADMIN_EMAIL) {
    await seedUpsert(users, [{
      username: process.env.INITIAL_ADMIN_USERNAME,
      email: process.env.INITIAL_ADMIN_EMAIL,
      displayName: process.env.INITIAL_ADMIN_DISPLAY_NAME ?? 'Sentra Administrator',
      role: Role.Admin,
      tokenVersion: 0,
      passwordHash: await bcrypt.hash(adminPassword, 12),
    }]);
  }

  const incidentDocs = [
    {
      incidentId: 'INC-4471',
      title: 'Ransomware behavior on FIN-WKS-014',
      description: 'A process spawned from a macro-enabled document began rapid sequential writes across user directories, consistent with encryption behavior.',
      severity: 'critical',
      status: 'active',
      threatType: 'Process injection -> mass file encryption',
      confidence: 97,
      source: 'seed-demo',
      sourceType: 'seed',
      detectedAt: '2026-09-10 06:41:12',
      updatedAt: '2026-09-10 06:41:16',
      affectedProcess: 'svchost32.exe',
      affectedFile: 'invoice_review.docm',
      affectedHost: 'FIN-WKS-014',
      networkIndicators: ['185.220.101.9'],
      timeline: [{ time: '06:41:12', message: 'Ransomware behavior detected' }],
      responseActions: ['Process terminated', 'Host isolated', 'Snapshot captured'],
      assignedUser: 'S. Achebe',
      notes: [],
    },
    {
      incidentId: 'INC-4468',
      title: 'Anomalous outbound beacon from DB-PROD-02',
      description: 'Periodic DNS queries to a newly registered domain with high entropy subdomains were detected.',
      severity: 'high',
      status: 'investigating',
      threatType: 'C2 beaconing over DNS',
      confidence: 84,
      source: 'seed-demo',
      sourceType: 'seed',
      detectedAt: '2026-09-10 05:58:03',
      affectedHost: 'DB-PROD-02',
      networkIndicators: ['94.142.241.12'],
      timeline: [],
      responseActions: ['Network isolated', 'Alert escalated'],
      assignedUser: 'S. Achebe',
      notes: [],
    },
  ];
  await seedUpsert(incidents, incidentDocs);

  await seedUpsert(events, [
    { eventId: 'LE-1', eventType: 'file_modification', severity: 'critical', host: 'FIN-WKS-014', message: 'Process svchost32.exe began sequential encrypted writes', source: 'seed-script', sourceType: 'seed', metadata: {}, timestamp: '2026-09-10T06:41:12.000Z' },
    { eventId: 'LE-2', eventType: 'detection', severity: 'critical', host: 'FIN-WKS-014', message: 'AI model classified behavior as ransomware, confidence 97%', source: 'seed-script', sourceType: 'seed', metadata: {}, timestamp: '2026-09-10T06:41:13.000Z' },
    { eventId: 'LE-7', eventType: 'dns', severity: 'high', host: 'DB-PROD-02', message: 'DNS beaconing pattern detected, confidence 84%', source: 'seed-script', sourceType: 'seed', metadata: {}, timestamp: '2026-09-10T05:58:03.000Z' },
  ]);

  await seedUpsert(detections, incidentDocs.map((i, index) => ({
    detectionId: `DET-${5510 + index}`,
    host: i.affectedHost,
    model: 'mock-behavioral-detector',
    prediction: 'ransomware',
    probability: i.confidence / 100,
    confidence: i.confidence,
    threatType: i.threatType,
    severity: i.severity,
    features: { fileCreationRate: 85, fileModificationRate: 112, registryOperations: 19, dnsRequests: 22 },
    source: 'seed-script',
    sourceType: 'seed',
    contributingFeatures: [{ feature: 'fileModificationRate', value: 112, importance: 0.34, direction: 'positive' }],
    recommendedResponse: 'Contain endpoint and collect forensic snapshot',
    timestamp: i.detectedAt,
  })));

  await seedUpsert(rules, [{ ruleId: 'FWR-1', name: 'Block known C2', action: 'block', target: '185.220.101.9', enabled: true, reason: 'Known C2 infrastructure' }]);
  await seedUpsert(firewallEvents, [
    { eventId: 'FW-9931', source: '192.168.4.14', destination: '185.220.101.9', port: 443, action: 'blocked', reason: 'Known C2 infrastructure', simulation: true, timestamp: '2026-09-10T06:41:14.000Z' },
    { eventId: 'FW-9929', source: '10.20.1.10', destination: '10.20.1.1', port: 53, action: 'allowed', reason: 'Standard DNS resolution', simulation: true, timestamp: '2026-09-10T06:12:47.000Z' },
  ]);
  await seedUpsert(actions, [
    { actionId: 'RA-2210', incidentId: 'INC-4471', actionType: 'terminate_process', target: 'svchost32.exe (PID 4821) on FIN-WKS-014', reason: 'Encryption entropy signature', status: 'success', startedAt: '2026-09-10T06:41:13.000Z', completedAt: '2026-09-10T06:41:13.500Z', result: 'Simulated process termination recorded', simulation: true },
    { actionId: 'RA-2209', incidentId: 'INC-4471', actionType: 'isolate_endpoint', target: 'FIN-WKS-014', reason: 'Ransomware confidence >= 95%', status: 'success', startedAt: '2026-09-10T06:41:16.000Z', completedAt: '2026-09-10T06:41:16.400Z', result: 'Simulated network isolation recorded', simulation: true },
  ]);
  await seedUpsert(shap, [{ incidentId: 'INC-4471', prediction: 'Ransomware behavior', features: [
    { feature: 'File write rate (files/sec)', value: 85, shapValue: 0.72, impact: 'high', importance: 0.34, direction: 'positive' },
    { feature: 'Shannon entropy of writes', value: 7.8, shapValue: 0.61, impact: 'high', importance: 0.28, direction: 'positive' },
  ] }]);
  await seedUpsert(notifications, [{ notificationId: 'N-1', type: 'ransomware', message: 'Ransomware detected on FIN-WKS-014', severity: 'critical', read: false, timestamp: '2026-09-10T06:41:13.000Z' }]);
  await seedUpsert(logs, [{ category: 'system', severity: 'info', message: 'Seed data loaded', metadata: {}, timestamp: new Date().toISOString() }]);
  await seedUpsert(settings, [{ key: 'global', detectionSensitivity: 'balanced', autoResponseEnabled: true, firewallSimulation: true, responseSimulation: true, notificationSettings: {}, systemConfiguration: { modelVersion: 'mock-behavioral-detector' } }]);

  await app.close();
  console.log('Sentra demo records were inserted without deleting existing data.');
}

bootstrap();
