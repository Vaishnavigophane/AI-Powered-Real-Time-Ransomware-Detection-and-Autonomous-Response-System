import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FirewallModule } from '../firewall/firewall.module';
import { PythonAiModule } from '../python-ai/python-ai.module';
import { FirewallEvent, FirewallEventSchema, FirewallRule, FirewallRuleSchema } from '../schemas/firewall.schema';
import { Incident, IncidentSchema } from '../schemas/incident.schema';
import { ResponseAction, ResponseActionSchema } from '../schemas/response-action.schema';
import { ShapExplanation, ShapExplanationSchema } from '../schemas/shap-explanation.schema';
import { SystemLog, SystemLogSchema } from '../schemas/system-log.schema';
import { ThreatDetection, ThreatDetectionSchema } from '../schemas/threat-detection.schema';
import { DetectionController } from './detection.controller';
import { DetectionService } from './detection.service';
import { AgentTokenGuard } from '../common/agent-token.guard';
import { ResponseModule } from '../response/response.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { Settings, SettingsSchema } from '../schemas/settings.schema';

@Module({
  imports: [
    PythonAiModule,
    FirewallModule,
    ResponseModule,
    NotificationsModule,
    MongooseModule.forFeature([
      { name: ThreatDetection.name, schema: ThreatDetectionSchema },
      { name: Incident.name, schema: IncidentSchema },
      { name: ShapExplanation.name, schema: ShapExplanationSchema },
      { name: FirewallEvent.name, schema: FirewallEventSchema },
      { name: FirewallRule.name, schema: FirewallRuleSchema },
      { name: ResponseAction.name, schema: ResponseActionSchema },
      { name: SystemLog.name, schema: SystemLogSchema },
      { name: Settings.name, schema: SettingsSchema },
    ]),
  ],
  controllers: [DetectionController],
  providers: [DetectionService, AgentTokenGuard],
  exports: [DetectionService],
})
export class DetectionModule {}
