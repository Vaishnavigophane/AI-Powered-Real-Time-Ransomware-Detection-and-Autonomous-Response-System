import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SecurityEvent, SecurityEventSchema } from '../schemas/security-event.schema';
import { MonitoringController } from './monitoring.controller';
import { MonitoringService } from './monitoring.service';
import { AgentTokenGuard } from '../common/agent-token.guard';

@Module({
  imports: [MongooseModule.forFeature([{ name: SecurityEvent.name, schema: SecurityEventSchema }])],
  controllers: [MonitoringController],
  providers: [MonitoringService, AgentTokenGuard],
  exports: [MonitoringService],
})
export class MonitoringModule {}
