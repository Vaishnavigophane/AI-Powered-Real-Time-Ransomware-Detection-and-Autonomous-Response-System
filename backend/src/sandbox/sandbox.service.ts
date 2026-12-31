import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { Model } from 'mongoose';
import { SecurityEventsGateway } from '../common/security-events.gateway';
import { FirewallService } from '../firewall/firewall.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PythonAiService } from '../python-ai/python-ai.service';
import { ResponseService } from '../response/response.service';
import { Incident } from '../schemas/incident.schema';
import { SandboxEvent, SandboxRun } from '../schemas/sandbox.schema';
import { ShapExplanation } from '../schemas/shap-explanation.schema';
import { SystemLog } from '../schemas/system-log.schema';
import { ThreatDetection } from '../schemas/threat-detection.schema';
import { IngestSandboxRunDto, RunSandboxDto } from './sandbox.dto';

const SIMULATED_IPS = {
  benign_cdn: { ip: '192.0.2.10', port: 443, domain: 'updates.example.test' },
  suspicious_relay: { ip: '198.51.100.44', port: 4444, domain: 'relay-sim.example.test' },
  c2_beacon: { ip: '203.0.113.77', port: 8443, domain: 'c2-sim.example.test' },
  exfil_endpoint: { ip: '198.51.100.128', port: 443, domain: 'staging-sim.example.test' },
} as const;

const SCENARIO_DESCRIPTIONS: Record<RunSandboxDto['scenario'], string> = {
  benign_office: 'Safe synthetic document creation, edits, and normal local activity.',
  suspicious_burst: 'Moderate bulk file modifications, extension changes, and unusual relay beacons (simulated).',
  ransomware_encryption_sim: 'Synthetic rapid file renaming, high-entropy writes, ransom note drop, and simulated C2 traffic inside an isolated temp directory.',
  exfiltration_c2_sim: 'Synthetic data staging with elevated entropy archive write and repeated simulated outbound C2/exfiltration connections.',
};

function shannonEntropy(buf: Buffer): number {
  if (!buf.length) return 0;
  const counts = new Map<number, number>();
  for (const byte of buf) counts.set(byte, (counts.get(byte) ?? 0) + 1);
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / buf.length;
    entropy -= p * Math.log2(p);
  }
  return Number(entropy.toFixed(4));
}

function pseudoHighEntropyBytes(seedText: string, size = 2048): Buffer {
  const chunks: Buffer[] = [];
  let len = 0;
  let counter = 0;
  while (len < size) {
    const digest = createHash('sha256').update(`${seedText}:${counter}`).digest();
    chunks.push(digest);
    len += digest.length;
    counter += 1;
  }
  return Buffer.concat(chunks).subarray(0, size);
}

@Injectable()
export class SandboxService {
  private readonly logger = new Logger(SandboxService.name);

  constructor(
    @InjectModel(SandboxRun.name) private readonly runs: Model<SandboxRun>,
    @InjectModel(SandboxEvent.name) private readonly events: Model<SandboxEvent>,
    @InjectModel(ThreatDetection.name) private readonly detections: Model<ThreatDetection>,
    @InjectModel(Incident.name) private readonly incidents: Model<Incident>,
    @InjectModel(ShapExplanation.name) private readonly explanations: Model<ShapExplanation>,
    @InjectModel(SystemLog.name) private readonly logs: Model<SystemLog>,
    private readonly ai: PythonAiService,
    private readonly firewall: FirewallService,
    private readonly response: ResponseService,
    private readonly notifications: NotificationsService,
    private readonly gateway: SecurityEventsGateway,
    private readonly config: ConfigService,
  ) {}

  private shortId(prefix: string) {
    return `${prefix}-${randomUUID().slice(0, 8).toUpperCase()}`;
  }

  listRuns(limit = 50) {
    return this.runs.find().sort({ startedAt: -1 }).limit(Math.min(Math.max(limit, 1), 200)).lean();
  }

  async getRun(runId: string) {
    const run = await this.runs.findOne({ runId }).lean();
    if (!run) throw new NotFoundException('Sandbox run not found');
    const events = await this.events.find({ runId }).sort({ timestamp: 1 }).limit(500).lean();
    return { run, events };
  }

  listEvents(category?: string, limit = 150) {
    const filter: Record<string, unknown> = {};
    if (category && ['file', 'process', 'network'].includes(category)) {
      filter.category = category;
    }
    return this.events.find(filter).sort({ timestamp: -1 }).limit(Math.min(Math.max(limit, 1), 500)).lean();
  }

  async runScenario(dto: RunSandboxDto) {
    const aiUrl = this.config.get<string>('AI_ENGINE_URL');
    let runPayload: IngestSandboxRunDto | null = null;

    if (aiUrl && typeof fetch === 'function') {
      try {
        const res = await fetch(`${aiUrl}/sandbox/run`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            scenario: dto.scenario,
            fileCount: dto.fileCount ?? 12,
            targetName: dto.targetName,
          }),
          signal: AbortSignal.timeout(20000),
        });
        if (res.ok) {
          runPayload = (await res.json()) as IngestSandboxRunDto;
        }
      } catch (err) {
        this.logger.warn(`AI engine /sandbox/run unavailable, using local isolated Node sandbox: ${(err as Error).message}`);
      }
    }

    if (!runPayload) {
      runPayload = await this.executeLocalIsolatedRun(dto);
    }

    return this.ingest({
      ...runPayload,
      autoRespond: dto.autoRespond ?? true,
    });
  }

  private async executeLocalIsolatedRun(dto: RunSandboxDto): Promise<IngestSandboxRunDto> {
    const runId = this.shortId('SBX');
    const host = `SANDBOX-${runId}`;
    const scenario = dto.scenario;
    const fileCount = Math.max(3, Math.min(dto.fileCount ?? 12, 60));
    const targetName = dto.targetName || `${scenario}.synthetic`;
    const startedAt = new Date().toISOString();
    const t0 = Date.now();

    const baseDir = path.join(os.tmpdir(), 'sentra_sandbox_runs');
    await fs.mkdir(baseDir, { recursive: true });
    const rootDir = await fs.mkdtemp(path.join(baseDir, `${runId}_`));
    const filesDir = path.resolve(rootDir, 'synthetic_files');
    await fs.mkdir(filesDir, { recursive: true });

    const resolveSafe = (rel: string) => {
      const candidate = path.resolve(filesDir, rel);
      if (!candidate.startsWith(filesDir + path.sep) && candidate !== filesDir) {
        throw new Error(`Blocked path escape outside sandbox: ${rel}`);
      }
      return candidate;
    };

    const events: Array<Record<string, unknown>> = [];
    const counts = {
      file_created: 0,
      file_modified: 0,
      file_deleted: 0,
      file_renamed: 0,
      process_created: 0,
      process_terminated: 0,
      network_connection: 0,
    };
    const entropyDeltas: number[] = [];
    let maxEntropy = 0;
    let extensionChanges = 0;
    let ransomNoteDropped = false;
    let suspiciousApiCalls = 0;
    let dnsRequests = 0;
    let registryOps = 0;
    let traversalBlocked = false;

    const pushEvent = (category: 'file' | 'process' | 'network', eventType: string, severity: string, message: string, metadata: Record<string, unknown>) => {
      events.push({
        eventId: this.shortId('SE'),
        runId,
        category,
        eventType,
        severity,
        message,
        metadata,
        timestamp: new Date().toISOString(),
        simulated: true,
      });
    };

    const networkSummaryMap = new Map<string, { ip: string; port: number; domain: string; count: number; totalBytesOut: number; suspicious: boolean }>();
    const addNetwork = (entry: { ip: string; port: number; domain: string }, bytesOut: number, suspicious: boolean, severity: string, eventType: string, msg: string) => {
      dnsRequests += 1;
      counts.network_connection += 1;
      const cur = networkSummaryMap.get(entry.ip) ?? { ...entry, count: 0, totalBytesOut: 0, suspicious: false };
      cur.count += 1;
      cur.totalBytesOut += bytesOut;
      cur.suspicious = cur.suspicious || suspicious;
      networkSummaryMap.set(entry.ip, cur);
      pushEvent('network', eventType, severity, msg, { ...entry, bytesOut, suspicious, blockedBySandbox: suspicious });
    };

    try {
      try {
        resolveSafe('../../sentra_escape_probe.txt');
      } catch {
        traversalBlocked = true;
        pushEvent('process', 'isolation_verified', 'info', 'Path traversal probe blocked by sandbox workspace confinement.', { blocked: true });
      }

      const originalFiles: Array<{ rel: string; entBefore: number }> = [];
      for (let i = 0; i < fileCount; i++) {
        const rel = path.join('docs', `report_${String(i + 1).padStart(2, '0')}.txt`);
        const content = Buffer.from(
          `Sentra AI Sandbox Synthetic Document #${i + 1}\nScenario: ${scenario} | Run: ${runId}\nHarmless dummy text.\n`.repeat(5),
          'utf8',
        );
        const entBefore = shannonEntropy(content);
        const full = resolveSafe(rel);
        await fs.mkdir(path.dirname(full), { recursive: true });
        await fs.writeFile(full, content);
        counts.file_created += 1;
        maxEntropy = Math.max(maxEntropy, entBefore);
        originalFiles.push({ rel, entBefore });
        pushEvent('file', 'file_created', 'info', `Synthetic file created: ${rel} (entropy ${entBefore})`, { path: rel, entropy: entBefore });
      }

      counts.process_created += 1;
      pushEvent('process', 'process_started', 'info', `Simulated process spawned in sandbox: ${targetName} (PID 91010, virtual)`, { processName: targetName, virtualPid: 91010 });

      if (scenario === 'benign_office') {
        for (const item of originalFiles.slice(0, Math.max(2, Math.floor(fileCount / 3)))) {
          const updated = Buffer.from(`Benign edit for ${item.rel} at ${new Date().toISOString()}\n`.repeat(6), 'utf8');
          const entAfter = shannonEntropy(updated);
          const delta = Number((entAfter - item.entBefore).toFixed(4));
          await fs.writeFile(resolveSafe(item.rel), updated);
          counts.file_modified += 1;
          entropyDeltas.push(delta);
          maxEntropy = Math.max(maxEntropy, entAfter);
          pushEvent('file', 'file_modified', 'info', `Normal document edit: ${item.rel}`, { path: item.rel, entropyDelta: delta });
        }
        addNetwork(SIMULATED_IPS.benign_cdn, 1240, false, 'info', 'network_connection', `Simulated benign HTTPS check: ${SIMULATED_IPS.benign_cdn.domain}`);
      } else if (scenario === 'suspicious_burst') {
        counts.process_created += 1;
        suspiciousApiCalls += 4;
        registryOps += 1;
        pushEvent('process', 'process_created', 'medium', 'Simulated helper process burst: sim_archiver.exe (virtual)', { processName: 'sim_archiver.exe', virtualPid: 91024 });
        for (const item of originalFiles.slice(0, Math.max(4, Math.floor(fileCount * 0.7)))) {
          const blob = pseudoHighEntropyBytes(`${runId}:${item.rel}`, 1024);
          const entAfter = shannonEntropy(blob);
          const delta = Number((entAfter - item.entBefore).toFixed(4));
          await fs.writeFile(resolveSafe(item.rel), blob);
          counts.file_modified += 1;
          entropyDeltas.push(delta);
          maxEntropy = Math.max(maxEntropy, entAfter);
          const dst = item.rel.replace('.txt', '.bak_sim');
          await fs.rename(resolveSafe(item.rel), resolveSafe(dst));
          counts.file_renamed += 1;
          extensionChanges += 1;
          pushEvent('file', 'file_renamed', 'medium', `Rapid rename & extension change: ${item.rel} -> ${dst}`, { oldPath: item.rel, path: dst, entropyDelta: delta });
        }
        addNetwork(SIMULATED_IPS.suspicious_relay, 18400, true, 'high', 'network_connection', `Simulated suspicious relay: ${SIMULATED_IPS.suspicious_relay.ip}:${SIMULATED_IPS.suspicious_relay.port}`);
        addNetwork(SIMULATED_IPS.suspicious_relay, 18400, true, 'high', 'network_connection', `Simulated suspicious relay #2: ${SIMULATED_IPS.suspicious_relay.ip}:${SIMULATED_IPS.suspicious_relay.port}`);
      } else if (scenario === 'ransomware_encryption_sim') {
        counts.process_created += 3;
        suspiciousApiCalls += 18;
        registryOps += 3;
        pushEvent('process', 'process_created', 'high', 'Simulated child process spawned: sim_encryptor.exe (virtual)', { processName: 'sim_encryptor.exe', virtualPid: 91041 });
        pushEvent('process', 'process_created', 'critical', 'Simulated shadow-copy deletion attempt intercepted (no host command executed)', { processName: 'vssadmin_sim', virtualPid: 91042 });
        pushEvent('process', 'process_created', 'high', 'Simulated persistence registry probe intercepted (no host registry touched)', { processName: 'powershell_sim', virtualPid: 91043 });

        for (const item of originalFiles) {
          const blob = pseudoHighEntropyBytes(`enc:${runId}:${item.rel}`, 2048);
          const entAfter = shannonEntropy(blob);
          const delta = Number((entAfter - item.entBefore).toFixed(4));
          await fs.writeFile(resolveSafe(item.rel), blob);
          counts.file_modified += 1;
          entropyDeltas.push(delta);
          maxEntropy = Math.max(maxEntropy, entAfter);
          pushEvent('file', 'file_encrypted_sim', 'high', `High-entropy overwrite detected: ${item.rel} (${item.entBefore} -> ${entAfter})`, { path: item.rel, entropyAfter: entAfter, entropyDelta: delta });
          const dst = `${item.rel}.sentra_locked`;
          await fs.rename(resolveSafe(item.rel), resolveSafe(dst));
          counts.file_renamed += 1;
          extensionChanges += 1;
          pushEvent('file', 'file_renamed', 'critical', `Suspicious rapid extension change: ${item.rel} -> ${dst}`, { oldPath: item.rel, path: dst, extensionChanged: true });
        }
        const noteRel = path.join('docs', 'README_SANDBOX_TEST_NOTE.txt');
        await fs.writeFile(resolveSafe(noteRel), 'SAFE SIMULATION NOTE: Generated inside Sentra isolated sandbox.');
        counts.file_created += 1;
        ransomNoteDropped = true;
        pushEvent('file', 'ransom_note_sim', 'critical', `Simulated ransom note dropped inside sandbox: ${noteRel}`, { path: noteRel, ransomNote: true });

        for (let i = 0; i < 3; i++) addNetwork(SIMULATED_IPS.c2_beacon, 4096, true, 'critical', 'network_c2_sim', `Simulated C2 beacon #${i + 1}: ${SIMULATED_IPS.c2_beacon.ip}:${SIMULATED_IPS.c2_beacon.port}`);
        for (let i = 0; i < 2; i++) addNetwork(SIMULATED_IPS.suspicious_relay, 8192, true, 'high', 'network_c2_sim', `Simulated relay #${i + 1}: ${SIMULATED_IPS.suspicious_relay.ip}:${SIMULATED_IPS.suspicious_relay.port}`);
        addNetwork(SIMULATED_IPS.exfil_endpoint, 64200, true, 'high', 'network_c2_sim', `Simulated exfil probe: ${SIMULATED_IPS.exfil_endpoint.ip}:${SIMULATED_IPS.exfil_endpoint.port}`);
        counts.process_terminated += 1;
        pushEvent('process', 'process_terminated', 'info', 'Simulated process sim_encryptor.exe halted after scenario completion.', { processName: 'sim_encryptor.exe', virtualPid: 91041 });
      } else {
        counts.process_created += 2;
        suspiciousApiCalls += 9;
        pushEvent('process', 'process_created', 'high', 'Simulated staging compressor spawned: sim_stage.exe (virtual)', { processName: 'sim_stage.exe', virtualPid: 91061 });
        const archiveRel = path.join('staging', 'bundle_sim.enc');
        const archiveFull = resolveSafe(archiveRel);
        await fs.mkdir(path.dirname(archiveFull), { recursive: true });
        const blob = pseudoHighEntropyBytes(`stage:${runId}`, 4096);
        const entAfter = shannonEntropy(blob);
        await fs.writeFile(archiveFull, blob);
        counts.file_created += 1;
        entropyDeltas.push(Number((entAfter - 3.8).toFixed(4)));
        maxEntropy = Math.max(maxEntropy, entAfter);
        pushEvent('file', 'file_staged_sim', 'high', `High-entropy staging archive created: ${archiveRel} (entropy ${entAfter})`, { path: archiveRel, entropy: entAfter });
        for (const item of originalFiles.slice(0, Math.max(3, Math.floor(fileCount / 2)))) {
          await fs.unlink(resolveSafe(item.rel));
          counts.file_deleted += 1;
          pushEvent('file', 'file_deleted', 'medium', `Synthetic staged source removed: ${item.rel}`, { path: item.rel });
        }
        for (let i = 0; i < 4; i++) addNetwork(SIMULATED_IPS.exfil_endpoint, 131072, true, 'critical', 'network_exfil_sim', `Simulated exfil stream #${i + 1}: ${SIMULATED_IPS.exfil_endpoint.ip}:${SIMULATED_IPS.exfil_endpoint.port}`);
        for (let i = 0; i < 4; i++) addNetwork(SIMULATED_IPS.c2_beacon, 8192, true, 'critical', 'network_exfil_sim', `Simulated C2 beacon #${i + 1}: ${SIMULATED_IPS.c2_beacon.ip}:${SIMULATED_IPS.c2_beacon.port}`);
      }

      const durationMs = Math.max(1, Date.now() - t0);
      const durationSec = Math.max(durationMs / 1000, 0.25);
      const totalFileOps = counts.file_created + counts.file_modified + counts.file_deleted + counts.file_renamed;
      const avgEntropyDelta = entropyDeltas.length ? Number((entropyDeltas.reduce((a, b) => a + b, 0) / entropyDeltas.length).toFixed(4)) : 0;
      const networkSummary = Array.from(networkSummaryMap.values());

      return {
        runId,
        scenario,
        scenarioDescription: SCENARIO_DESCRIPTIONS[scenario],
        targetName,
        host,
        status: 'completed',
        simulation: true,
        startedAt,
        completedAt: new Date().toISOString(),
        durationMs,
        summary: {
          filesCreated: counts.file_created,
          filesModified: counts.file_modified,
          filesDeleted: counts.file_deleted,
          filesRenamed: counts.file_renamed,
          extensionChanges,
          ransomNoteDropped,
          avgEntropyDelta,
          maxEntropy,
          processEvents: events.filter((e) => e.category === 'process').length,
          networkEvents: events.filter((e) => e.category === 'network').length,
          suspiciousIpCount: networkSummary.filter((n) => n.suspicious).length,
        },
        features: {
          host,
          endpointId: runId,
          featureVersion: 'sentra.behavior.v1',
          windowSeconds: Number(durationSec.toFixed(3)),
          observedAt: new Date().toISOString(),
          processName: targetName,
          fileCreationRate: Number((counts.file_created / durationSec).toFixed(3)),
          fileModificationRate: Number((counts.file_modified / durationSec).toFixed(3)),
          fileDeletionRate: Number((counts.file_deleted / durationSec).toFixed(3)),
          fileRenameRate: Number((counts.file_renamed / durationSec).toFixed(3)),
          fileOperationCount: totalFileOps,
          processCreationCount: counts.process_created,
          processTerminationCount: counts.process_terminated,
          processCpuPercent: Number(Math.min(98, 4 + counts.file_modified * 3.5 + counts.process_created * 8).toFixed(2)),
          processMemoryMb: Number((32 + totalFileOps * 2.1 + counts.process_created * 18).toFixed(2)),
          networkConnections: networkSummary.length,
          networkConnectionEvents: counts.network_connection,
          networkConnectionRate: Number((counts.network_connection / durationSec).toFixed(3)),
          registryOperations: registryOps,
          dnsRequests,
          suspiciousApiCalls,
          avgEntropyDelta,
          maxEntropy,
          extensionChangeCount: extensionChanges,
          ransomNoteDropped,
        },
        networkSummary,
        isolation: {
          isolatedWorkspace: true,
          workspacePath: rootDir,
          cleanedUp: true,
          pathTraversalBlocked: traversalBlocked,
          filesOutsideWorkspace: 0,
          hostNetworkSocketsOpened: 0,
          hostProcessesModified: 0,
          personalFilesAccessed: 0,
          passed: traversalBlocked,
        },
        events,
      };
    } finally {
      await fs.rm(rootDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  async ingest(dto: IngestSandboxRunDto) {
    const aiAnalysis = await this.ai.analyzeSandbox({
      runId: dto.runId,
      host: dto.host,
      features: dto.features,
      networkSummary: dto.networkSummary ?? [],
    });

    const threatScore = Number(aiAnalysis.modelScore ?? 0);
    const riskLevel = String(aiAnalysis.riskLevel ?? 'Benign');
    const severity = String(aiAnalysis.severity ?? 'low');

    const rawEvents = Array.isArray(dto.events) ? dto.events : [];
    if (rawEvents.length > 0) {
      await this.events.insertMany(
        rawEvents.map((e) => ({
          eventId: String(e.eventId ?? this.shortId('SE')),
          runId: dto.runId,
          category: (e.category as 'file' | 'process' | 'network') ?? 'file',
          eventType: String(e.eventType ?? 'sandbox_event'),
          severity: String(e.severity ?? 'info'),
          message: String(e.message ?? 'Sandbox behavioral event'),
          metadata: (e.metadata as Record<string, unknown>) ?? {},
          simulated: true,
          timestamp: String(e.timestamp ?? new Date().toISOString()),
        })),
      );
    }

    const detection = await this.detections.create({
      detectionId: this.shortId('DET'),
      host: dto.host,
      model: aiAnalysis.provider,
      prediction: aiAnalysis.prediction,
      modelScore: threatScore,
      scoreMeaning: aiAnalysis.scoreMeaning,
      riskLevel,
      modelVersion: aiAnalysis.modelVersion,
      detectionTimestamp: aiAnalysis.detectionTimestamp,
      threatType: aiAnalysis.threatType,
      severity,
      features: dto.features,
      source: 'sentra-sandbox',
      sourceType: 'simulation',
      contributingFeatures: aiAnalysis.contributingFeatures ?? [],
      recommendedResponse: aiAnalysis.recommendedResponse,
      timestamp: new Date().toISOString(),
    });
    const detectionObj = detection.toObject();
    this.gateway.emitEvent('threat:detected', detectionObj);

    let incidentId: string | undefined;
    const recommendationIds: string[] = [];
    const responseActionIds: string[] = [];

    const isSuspiciousOrHigher = threatScore >= 0.35;
    if (isSuspiciousOrHigher) {
      const now = new Date().toISOString();
      const explanationText = String(aiAnalysis.explanation ?? aiAnalysis.recommendedResponse ?? 'Sandbox behavioral anomaly detected.');
      incidentId = this.shortId('INC');
      const netIndicators = (dto.networkSummary ?? [])
        .filter((n) => Boolean(n.suspicious))
        .map((n) => String(n.ip ?? ''))
        .filter(Boolean);

      const incident = await this.incidents.create({
        incidentId,
        title: `${aiAnalysis.threatType} in ${dto.runId}`,
        description: `${explanationText} Executed safely inside isolated sandbox (${dto.scenario}).`,
        severity,
        status: dto.autoRespond !== false && threatScore >= 0.60 ? 'contained' : 'active',
        threatType: aiAnalysis.threatType,
        confidence: Math.round(threatScore * 100),
        modelScore: threatScore,
        riskLevel,
        modelVersion: aiAnalysis.modelVersion,
        source: 'sentra-sandbox',
        sourceType: 'simulation',
        detectedAt: now,
        updatedAt: now,
        affectedProcess: dto.targetName,
        affectedHost: dto.host,
        networkIndicators: netIndicators,
        timeline: [
          { time: now, message: `Sandbox run ${dto.runId} (${dto.scenario}) completed in ${dto.durationMs}ms` },
          { time: now, message: `AI scoring (${aiAnalysis.scoringMode ?? 'heuristic'}): ${(threatScore * 100).toFixed(1)}% (${riskLevel})` },
          { time: now, message: explanationText },
        ],
        responseActions: [],
        assignedUser: 'Sentra Automation',
        notes: ['All sandbox file, process, and network behaviors were isolated and simulated.'],
      });

      await this.explanations.create({
        incidentId,
        prediction: aiAnalysis.threatType,
        features: (aiAnalysis.contributingFeatures ?? []).map((f) => ({
          ...f,
          shapValue: f['shapValue'] ?? f['impact'],
        })),
      });

      await this.notifications.create(
        'detection',
        `Sandbox ${dto.runId} (${dto.scenario}): ${riskLevel} — score ${(threatScore * 100).toFixed(1)}%`,
        severity,
      );

      for (const rec of aiAnalysis.firewallRecommendations ?? []) {
        const savedRec = await this.firewall.createRecommendation({
          ...rec,
          incidentId,
          sandboxRunId: dto.runId,
        });
        if (savedRec) {
          recommendationIds.push(savedRec.recommendationId);
        }
      }

      if (dto.autoRespond !== false && threatScore >= 0.60) {
        const simActions: Array<{
          actionType: 'terminate_process' | 'quarantine_file' | 'isolate_network' | 'create_firewall_rule';
          target: string;
          reason: string;
          requiresAuthorization?: boolean;
          firewallRecommendationId?: string;
        }> = [
          {
            actionType: 'terminate_process',
            target: dto.targetName,
            reason: `Sandbox threat score ${(threatScore * 100).toFixed(1)}%: ${explanationText}`,
          },
          {
            actionType: 'quarantine_file',
            target: `${dto.host}:\\synthetic_files\\*`,
            reason: `Isolate synthetic encrypted/renamed artifacts from ${dto.runId}`,
          },
          {
            actionType: 'isolate_network',
            target: dto.host,
            reason: `Contain simulated outbound C2/exfiltration in ${dto.runId}`,
          },
        ];

        const firstRecId = recommendationIds[0];
        const firstRec = (aiAnalysis.firewallRecommendations ?? [])[0];
        if (firstRec) {
          simActions.push({
            actionType: 'create_firewall_rule',
            target: `${firstRec.ip}:${firstRec.port}`,
            reason: `Authorization required before applying real Windows Defender Firewall block for ${firstRec.ip}:${firstRec.port}`,
            requiresAuthorization: true,
            firewallRecommendationId: firstRecId,
          });
        }

        for (const item of simActions) {
          const act = await this.response.execute({
            incidentId,
            actionType: item.actionType,
            target: item.target,
            reason: item.reason,
            requiresAuthorization: item.requiresAuthorization,
            threatScore,
            explanation: explanationText,
            firewallRecommendationId: item.firewallRecommendationId,
          });
          responseActionIds.push(act.actionId);
        }
      }

      this.gateway.emitEvent('incident:created', incident.toObject());
    }

    const runDoc = await this.runs.create({
      runId: dto.runId,
      scenario: dto.scenario,
      scenarioDescription: dto.scenarioDescription ?? SCENARIO_DESCRIPTIONS[dto.scenario as RunSandboxDto['scenario']],
      targetName: dto.targetName,
      host: dto.host,
      status: dto.status ?? 'completed',
      simulation: true,
      startedAt: dto.startedAt,
      completedAt: dto.completedAt,
      durationMs: dto.durationMs,
      summary: dto.summary,
      features: dto.features,
      networkSummary: dto.networkSummary ?? [],
      isolation: dto.isolation,
      aiAnalysis,
      threatScore,
      riskLevel,
      scoringMode: aiAnalysis.scoringMode,
      incidentId,
      detectionId: detectionObj.detectionId,
      recommendationIds,
      responseActionIds,
    });

    await this.logs.create({
      category: 'sandbox',
      severity,
      message: `Sandbox run ${dto.runId} (${dto.scenario}) finished: ${riskLevel} (${(threatScore * 100).toFixed(1)}%)`,
      metadata: { runId: dto.runId, incidentId, recommendationIds, responseActionIds },
      timestamp: new Date().toISOString(),
    });

    const runObj = runDoc.toObject();
    this.gateway.emitEvent('sandbox:completed', runObj);
    return { run: runObj, aiAnalysis, detection: detectionObj, incidentId, recommendationIds, responseActionIds };
  }
}
