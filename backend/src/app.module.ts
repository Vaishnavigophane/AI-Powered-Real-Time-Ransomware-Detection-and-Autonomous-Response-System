import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { DetectionModule } from './detection/detection.module';
import { ResponseModule } from './response/response.module';
import { MonitorModule } from './monitor/monitor.module';
import { IncidentModule } from './incident/incident.module';
import { AssistantModule } from './assistant/assistant.module';
import { DashboardModule } from './dashboard/dashboard.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    EventEmitterModule.forRoot(),
    MongooseModule.forRoot(
      process.env.MONGO_URI || 'mongodb://localhost:27017/ransomware_detection'
    ),
    DetectionModule,
    ResponseModule,
    MonitorModule,
    IncidentModule,
    AssistantModule,
    DashboardModule,
  ],
})
export class AppModule {}
