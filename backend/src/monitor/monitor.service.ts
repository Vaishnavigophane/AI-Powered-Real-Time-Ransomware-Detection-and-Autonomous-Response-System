import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom, timeout, catchError, of } from 'rxjs';

const AI_ENGINE_URL = process.env.AI_ENGINE_URL || 'http://localhost:8000';
const REQUEST_TIMEOUT = 8000; // 8 seconds

@Injectable()
export class MonitorService {
  private readonly logger = new Logger(MonitorService.name);

  constructor(private readonly http: HttpService) {}

  async startMonitoring(watchPaths: string[]) {
    const { data } = await firstValueFrom(
      this.http.post(`${AI_ENGINE_URL}/api/monitor/start`, { watch_paths: watchPaths }).pipe(
        timeout(REQUEST_TIMEOUT)
      )
    );
    this.logger.log(`Monitoring started: ${watchPaths.join(', ')}`);
    return data;
  }

  async stopMonitoring() {
    try {
      const { data } = await firstValueFrom(
        this.http.post(`${AI_ENGINE_URL}/api/monitor/stop`).pipe(
          timeout(REQUEST_TIMEOUT),
          catchError((err) => {
            this.logger.warn(`Stop monitoring timed out or failed: ${err.message}. Treating as stopped.`);
            return of({ data: { status: 'stopped', message: 'forced stop' } });
          })
        )
      );
      return data;
    } catch {
      // Even if the AI engine is unreachable, report success to the frontend
      return { status: 'stopped', message: 'monitor stopped (engine unreachable)' };
    }
  }

  async getStatus() {
    try {
      const { data } = await firstValueFrom(
        this.http.get(`${AI_ENGINE_URL}/api/monitor/status`).pipe(
          timeout(REQUEST_TIMEOUT),
          catchError(() => of({ data: { monitoring: false, buffered_events: 0 } }))
        )
      );
      return data;
    } catch {
      return { monitoring: false, buffered_events: 0 };
    }
  }

  async getRecentEvents(limit = 100) {
    try {
      const { data } = await firstValueFrom(
        this.http.get(`${AI_ENGINE_URL}/api/monitor/events?limit=${limit}`).pipe(
          timeout(REQUEST_TIMEOUT),
          catchError(() => of({ data: { events: [], total: 0 } }))
        )
      );
      return data;
    } catch {
      return { events: [], total: 0 };
    }
  }
}
