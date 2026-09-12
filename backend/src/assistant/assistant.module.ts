import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';

@Module({
  imports: [HttpModule],
  controllers: [AssistantController],
  providers: [AssistantService],
})
export class AssistantModule {}
