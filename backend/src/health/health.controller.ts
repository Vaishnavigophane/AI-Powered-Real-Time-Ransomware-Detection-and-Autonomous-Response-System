import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiTags } from '@nestjs/swagger';
import { Connection } from 'mongoose';
import { Public } from '../common/public.decorator';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly config: ConfigService,
  ) {}

  @Get()
  @Public()
  async health() {
    let aiEngine = 'unconfigured';
    let mlranModelReady = false;
    let pytorchModelReady = false;
    let windowModelReady = false;
    let shapReady = false;
    let langchainReady = false;
    let faissReady = false;
    let llamaAvailable = false;
    let aiModelVersion: string | null = null;
    let aiDataset: string | null = null;
    const url = this.config.get<string>('AI_ENGINE_URL');
    if (url && typeof fetch === 'function') {
      try {
        const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(2500) });
        if (!res.ok) {
          aiEngine = 'unhealthy';
        } else {
          const body = (await res.json()) as Record<string, unknown>;
          mlranModelReady = Boolean(body.mlranModelReady);
          pytorchModelReady = Boolean(body.pytorchModelReady);
          windowModelReady = Boolean(body.windowModelReady);
          shapReady = Boolean(body.shapReady);
          langchainReady = Boolean(body.langchainReady);
          faissReady = Boolean(body.faissReady);
          llamaAvailable = Boolean(body.llamaAvailable);
          aiModelVersion = (body.model as string | null) ?? null;
          aiDataset = (body.dataset as string | null) ?? null;
          aiEngine = body.modelReady ? 'healthy' : 'model_unavailable';
        }
      } catch {
        aiEngine = 'unreachable';
      }
    }

    const simFw = this.config.get<string>('FIREWALL_SIMULATION') !== 'false';
    const allowRealFw = this.config.get<string>('FIREWALL_ENABLE_REAL') === 'true';

    return {
      status: 'ok',
      mongodb: this.connection.readyState === 1 ? 'connected' : 'disconnected',
      aiEngine,
      mlranModelReady,
      pytorchModelReady,
      windowModelReady,
      shapReady,
      langchainReady,
      faissReady,
      llamaAvailable,
      aiModelVersion,
      aiDataset,
      firewallApi: 'Windows Defender Firewall API',
      responseMode: this.config.get<string>('RESPONSE_SIMULATION') === 'false' ? 'disabled_without_provider' : 'simulation',
      firewallMode: simFw ? 'simulation' : allowRealFw ? 'windows-defender-firewall-live' : 'disabled_without_provider',
      timestamp: new Date().toISOString(),
    };
  }
}
