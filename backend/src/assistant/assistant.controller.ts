import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AssistantService } from './assistant.service';
import { Roles } from '../common/roles.decorator';
import { RoleGroups } from '../common/enums';
import { ChatDto } from './assistant.dto';

@ApiTags('AI assistant')
@Controller('assistant')
export class AssistantController {
  constructor(private readonly service: AssistantService) {}

  @Get('status')
  @Roles(...RoleGroups.read)
  status() {
    return this.service.status();
  }

  @Post('chat')
  @Roles(...RoleGroups.analyst)
  chat(@Body() dto: ChatDto) {
    return this.service.chat(dto.message, dto.incidentId);
  }
}
