import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { Incident, IncidentSchema } from '../schemas/incident.schema';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';

@Module({
  imports: [ConfigModule, MongooseModule.forFeature([{ name: Incident.name, schema: IncidentSchema }])],
  controllers: [AssistantController],
  providers: [AssistantService],
})
export class AssistantModule {}
