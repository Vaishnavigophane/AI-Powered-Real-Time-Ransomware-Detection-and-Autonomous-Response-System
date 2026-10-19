import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AssistantService } from './assistant.service';
import { ChatDto } from './assistant.dto';

@ApiTags('AI assistant')
@Controller('assistant')
export class AssistantController {
  constructor(private readonly service: AssistantService) {}

  @Post('chat')
  chat(@Body() dto: ChatDto) {
    return this.service.chat(dto.message, dto.incidentId);
  }
}
