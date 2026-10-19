import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PythonAiModule } from '../python-ai/python-ai.module';
import { FirewallEvent, FirewallEventSchema } from '../schemas/firewall.schema';
import { Incident, IncidentSchema } from '../schemas/incident.schema';
import { ResponseAction, ResponseActionSchema } from '../schemas/response-action.schema';
import { ShapExplanation, ShapExplanationSchema } from '../schemas/shap-explanation.schema';
import { SystemLog, SystemLogSchema } from '../schemas/system-log.schema';
import { ThreatDetection, ThreatDetectionSchema } from '../schemas/threat-detection.schema';
import { DetectionController } from './detection.controller';
import { DetectionService } from './detection.service';

@Module({
  imports: [
    PythonAiModule,
    MongooseModule.forFeature([
      { name: ThreatDetection.name, schema: ThreatDetectionSchema },
      { name: Incident.name, schema: IncidentSchema },
      { name: ShapExplanation.name, schema: ShapExplanationSchema },
      { name: FirewallEvent.name, schema: FirewallEventSchema },
      { name: ResponseAction.name, schema: ResponseActionSchema },
      { name: SystemLog.name, schema: SystemLogSchema },
    ]),
  ],
  controllers: [DetectionController],
  providers: [DetectionService],
  exports: [DetectionService],
})
export class DetectionModule {}
