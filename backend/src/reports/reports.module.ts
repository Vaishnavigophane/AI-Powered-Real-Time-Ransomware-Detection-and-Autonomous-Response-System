import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FirewallEvent, FirewallEventSchema } from '../schemas/firewall.schema';
import { Incident, IncidentSchema } from '../schemas/incident.schema';
import { ResponseAction, ResponseActionSchema } from '../schemas/response-action.schema';
import { SystemLog, SystemLogSchema } from '../schemas/system-log.schema';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Incident.name, schema: IncidentSchema },
      { name: FirewallEvent.name, schema: FirewallEventSchema },
      { name: ResponseAction.name, schema: ResponseActionSchema },
      { name: SystemLog.name, schema: SystemLogSchema },
    ]),
  ],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
