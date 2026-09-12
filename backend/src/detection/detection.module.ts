import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { DetectionController } from './detection.controller';
import { DetectionService } from './detection.service';
import { Incident, IncidentSchema } from '../schemas/incident.schema';

@Module({
  imports: [
    HttpModule,
    MongooseModule.forFeature([{ name: Incident.name, schema: IncidentSchema }]),
  ],
  controllers: [DetectionController],
  providers: [DetectionService],
  exports: [DetectionService],
})
export class DetectionModule {}
