import { Controller, Post, Get, Body } from '@nestjs/common';
import { IsOptional, IsString, MinLength } from 'class-validator';
import { AssistantService } from './assistant.service';

class QueryDto {
  @IsString()
  @MinLength(1)
  question: string;

  @IsOptional()
  @IsString()
  context?: string;
}

@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistantService: AssistantService) {}

  @Post('query')
  query(@Body() body: QueryDto) {
    return this.assistantService.query(body.question, body.context);
  }

  @Post('init')
  init() {
    return this.assistantService.initialize();
  }

  @Get('status')
  status() {
    return this.assistantService.getStatus();
  }
}
