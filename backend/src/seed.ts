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
  const includeDemo = process.argv.includes('--demo');
  const app = await NestFactory.createApplicationContext(AppModule);
  const users = app.get<Model<User>>(getModelToken(User.name));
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

  await seedUpsert(settings, [{
    key: 'global',
    detectionSensitivity: 'balanced',
    autoResponseEnabled: true,
    firewallSimulation: process.env.FIREWALL_SIMULATION !== 'false',
    responseSimulation: process.env.RESPONSE_SIMULATION !== 'false',
    notificationSettings: {
      ransomwareDetected: true,
      processTerminated: true,
      fileQuarantined: true,
      networkIsolated: true,
      firewallBlocked: true,
    },
    systemConfiguration: {
      modelVersion: 'mlran-ransomware-v1',
      dataset: 'MLRan (Zenodo 23403681, CC BY 4.0)',
      ragProvider: 'langchain-faiss-ollama',
    },
  }]);

  if (includeDemo) {
    const incidents = app.get<Model<Incident>>(getModelToken(Incident.name));
    const events = app.get<Model<SecurityEvent>>(getModelToken(SecurityEvent.name));
    const detections = app.get<Model<ThreatDetection>>(getModelToken(ThreatDetection.name));
    const rules = app.get<Model<FirewallRule>>(getModelToken(FirewallRule.name));
    const firewallEvents = app.get<Model<FirewallEvent>>(getModelToken(FirewallEvent.name));
    const actions = app.get<Model<ResponseAction>>(getModelToken(ResponseAction.name));
    const shap = app.get<Model<ShapExplanation>>(getModelToken(ShapExplanation.name));
    const notifications = app.get<Model<Notification>>(getModelToken(Notification.name));
    const logs = app.get<Model<SystemLog>>(getModelToken(SystemLog.name));

    const incidentDocs = [
      {
        incidentId: 'INC-DEMO-01',
        title: '[DEV DEMO] Ransomware behavior sample',
        description: 'Explicit --demo development fixture record. Not live telemetry.',
        severity: 'critical',
        status: 'active',
        threatType: 'Demo fixture',
        confidence: 97,
        source: 'seed-demo',
        sourceType: 'seed',
        detectedAt: new Date().toISOString(),
        affectedHost: 'DEMO-WKS-01',
        networkIndicators: ['203.0.113.77'],
        timeline: [],
        responseActions: [],
        notes: ['Inserted with explicit --demo flag.'],
      },
    ];
    await seedUpsert(incidents, incidentDocs);
    await seedUpsert(events, [
      { eventId: 'LE-DEMO-01', eventType: 'file_modification', severity: 'info', host: 'DEMO-WKS-01', message: '[DEV DEMO] Sample event', source: 'seed-script', sourceType: 'seed', metadata: {}, timestamp: new Date().toISOString() },
    ]);
    await seedUpsert(detections, incidentDocs.map((i) => ({
      detectionId: 'DET-DEMO-01',
      host: i.affectedHost,
      model: 'seed-demo-fixture',
      prediction: 'ransomware',
      confidence: i.confidence,
      threatType: i.threatType,
      severity: i.severity,
      features: {},
      source: 'seed-script',
      sourceType: 'seed',
      contributingFeatures: [],
      timestamp: i.detectedAt,
    })));
    await seedUpsert(rules, []);
    await seedUpsert(firewallEvents, []);
    await seedUpsert(actions, []);
    await seedUpsert(shap, []);
    await seedUpsert(notifications, []);
    await seedUpsert(logs, [{ category: 'system', severity: 'info', message: 'Dev demo fixture loaded (--demo)', metadata: {}, timestamp: new Date().toISOString() }]);
    console.log('Initial admin, settings, and explicit --demo fixture records ensured.');
  } else {
    console.log('Initial admin account and default settings ensured. No fake/dummy security records were inserted.');
  }

  await app.close();
}

bootstrap();
