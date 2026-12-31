import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { FirewallEvent, FirewallEventSchema } from '../schemas/firewall.schema';
import { Incident, IncidentSchema } from '../schemas/incident.schema';
import { ResponseAction, ResponseActionSchema } from '../schemas/response-action.schema';
import { SecurityEvent, SecurityEventSchema } from '../schemas/security-event.schema';
import { ThreatDetection, ThreatDetectionSchema } from '../schemas/threat-detection.schema';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [
    ConfigModule,
    MongooseModule.forFeature([
      { name: Incident.name, schema: IncidentSchema },
      { name: SecurityEvent.name, schema: SecurityEventSchema },
      { name: ThreatDetection.name, schema: ThreatDetectionSchema },
      { name: FirewallEvent.name, schema: FirewallEventSchema },
      { name: ResponseAction.name, schema: ResponseActionSchema },
    ]),
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
