import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { Incident, IncidentSchema } from '../schemas/incident.schema';
import { SystemLog, SystemLogSchema } from '../schemas/system-log.schema';
import { UnnatiSyncLog, UnnatiSyncLogSchema } from '../schemas/unnati-sync.schema';
import { UnnatiController } from './unnati.controller';
import { UnnatiService } from './unnati.service';

@Module({
  imports: [
    ConfigModule,
    MongooseModule.forFeature([
      { name: UnnatiSyncLog.name, schema: UnnatiSyncLogSchema },
      { name: Incident.name, schema: IncidentSchema },
      { name: SystemLog.name, schema: SystemLogSchema },
    ]),
  ],
  controllers: [UnnatiController],
  providers: [UnnatiService],
  exports: [UnnatiService],
})
export class UnnatiModule {}
