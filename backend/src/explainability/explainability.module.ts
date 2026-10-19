import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PythonAiModule } from '../python-ai/python-ai.module';
import { ShapExplanation, ShapExplanationSchema } from '../schemas/shap-explanation.schema';
import { ExplainabilityController } from './explainability.controller';
import { ExplainabilityService } from './explainability.service';

@Module({
  imports: [PythonAiModule, MongooseModule.forFeature([{ name: ShapExplanation.name, schema: ShapExplanationSchema }])],
  controllers: [ExplainabilityController],
  providers: [ExplainabilityService],
})
export class ExplainabilityModule {}
