import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AgentTokenGuard } from '../common/agent-token.guard';
import { FirewallModule } from '../firewall/firewall.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PythonAiModule } from '../python-ai/python-ai.module';
import { ResponseModule } from '../response/response.module';
import { Incident, IncidentSchema } from '../schemas/incident.schema';
import { SandboxEvent, SandboxEventSchema, SandboxRun, SandboxRunSchema } from '../schemas/sandbox.schema';
import { ShapExplanation, ShapExplanationSchema } from '../schemas/shap-explanation.schema';
import { SystemLog, SystemLogSchema } from '../schemas/system-log.schema';
import { ThreatDetection, ThreatDetectionSchema } from '../schemas/threat-detection.schema';
import { SandboxController } from './sandbox.controller';
import { SandboxService } from './sandbox.service';

@Module({
  imports: [
    ConfigModule,
    PythonAiModule,
    FirewallModule,
    ResponseModule,
    NotificationsModule,
    MongooseModule.forFeature([
      { name: SandboxRun.name, schema: SandboxRunSchema },
      { name: SandboxEvent.name, schema: SandboxEventSchema },
      { name: ThreatDetection.name, schema: ThreatDetectionSchema },
      { name: Incident.name, schema: IncidentSchema },
      { name: ShapExplanation.name, schema: ShapExplanationSchema },
      { name: SystemLog.name, schema: SystemLogSchema },
    ]),
  ],
  controllers: [SandboxController],
  providers: [SandboxService, AgentTokenGuard],
  exports: [SandboxService],
})
export class SandboxModule {}
