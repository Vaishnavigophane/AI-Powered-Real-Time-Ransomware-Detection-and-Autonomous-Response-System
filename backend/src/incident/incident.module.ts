import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IncidentController } from './incident.controller';
import { IncidentService } from './incident.service';
import { Incident, IncidentSchema } from '../schemas/incident.schema';
import { Action, ActionSchema } from '../schemas/action.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Incident.name, schema: IncidentSchema },
      { name: Action.name, schema: ActionSchema },
    ]),
  ],
  controllers: [IncidentController],
  providers: [IncidentService],
  exports: [IncidentService],
})
export class IncidentModule {}
