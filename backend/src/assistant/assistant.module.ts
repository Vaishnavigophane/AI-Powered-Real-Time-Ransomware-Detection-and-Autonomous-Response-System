import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { PythonAiModule } from '../python-ai/python-ai.module';
import { Incident, IncidentSchema } from '../schemas/incident.schema';
import { ResponseAction, ResponseActionSchema } from '../schemas/response-action.schema';
import { ShapExplanation, ShapExplanationSchema } from '../schemas/shap-explanation.schema';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';

@Module({
  imports: [
    ConfigModule,
    PythonAiModule,
    MongooseModule.forFeature([
      { name: Incident.name, schema: IncidentSchema },
      { name: ShapExplanation.name, schema: ShapExplanationSchema },
      { name: ResponseAction.name, schema: ResponseActionSchema },
    ]),
  ],
  controllers: [AssistantController],
  providers: [AssistantService],
})
export class AssistantModule {}
