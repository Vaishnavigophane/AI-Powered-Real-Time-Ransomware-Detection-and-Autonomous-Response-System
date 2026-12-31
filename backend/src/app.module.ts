import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { AssistantModule } from './assistant/assistant.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { DetectionModule } from './detection/detection.module';
import { ExplainabilityModule } from './explainability/explainability.module';
import { FirewallModule } from './firewall/firewall.module';
import { HealthModule } from './health/health.module';
import { IncidentsModule } from './incidents/incidents.module';
import { LogsModule } from './logs/logs.module';
import { MonitoringModule } from './monitoring/monitoring.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ReportsModule } from './reports/reports.module';
import { ResponseModule } from './response/response.module';
import { SandboxModule } from './sandbox/sandbox.module';
import { SettingsModule } from './settings/settings.module';
import { UnnatiModule } from './unnati/unnati.module';
import { RealtimeModule } from './common/realtime.module';
import { SystemLog, SystemLogSchema } from './schemas/system-log.schema';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './common/roles.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get<string>('MONGODB_URI') ?? 'mongodb://localhost:27017/sentra_security',
      }),
    }),
    MongooseModule.forFeature([{ name: SystemLog.name, schema: SystemLogSchema }]),
    RealtimeModule,
    AuthModule,
    DashboardModule,
    MonitoringModule,
    DetectionModule,
    IncidentsModule,
    FirewallModule,
    ResponseModule,
    SandboxModule,
    UnnatiModule,
    ExplainabilityModule,
    AssistantModule,
    ReportsModule,
    LogsModule,
    NotificationsModule,
    SettingsModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
