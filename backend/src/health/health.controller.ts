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
    const url = this.config.get<string>('AI_ENGINE_URL');
    if (url && typeof fetch === 'function') {
      try {
        const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(1200) });
        if (!res.ok) aiEngine = 'unhealthy';
        else {
          const body = await res.json() as { modelReady?: boolean };
          aiEngine = body.modelReady ? 'healthy' : 'model_unavailable';
        }
      } catch {
        aiEngine = 'unreachable';
      }
    }

    return {
      status: 'ok',
      mongodb: this.connection.readyState === 1 ? 'connected' : 'disconnected',
      aiEngine,
      responseMode: this.config.get<string>('RESPONSE_SIMULATION') === 'false' ? 'disabled_without_provider' : 'simulation',
      firewallMode: this.config.get<string>('FIREWALL_SIMULATION') === 'false' ? 'disabled_without_provider' : 'simulation',
      timestamp: new Date().toISOString(),
    };
  }
}
