import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiTags } from '@nestjs/swagger';
import { Connection } from 'mongoose';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly config: ConfigService,
  ) {}

  @Get()
  async health() {
    let aiEngine = 'unconfigured';
    const url = this.config.get<string>('AI_ENGINE_URL');
    if (url && typeof fetch === 'function') {
      try {
        const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(1200) });
        aiEngine = res.ok ? 'healthy' : 'unhealthy';
      } catch {
        aiEngine = 'unreachable';
      }
    }

    return {
      status: 'ok',
      mongodb: this.connection.readyState === 1 ? 'connected' : 'disconnected',
      aiEngine,
      timestamp: new Date().toISOString(),
    };
  }
}
