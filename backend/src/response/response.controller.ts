import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ExecuteResponseDto } from './response.dto';
import { ResponseService } from './response.service';

@ApiTags('autonomous response')
@Controller('response')
export class ResponseController {
  constructor(private readonly service: ResponseService) {}

  @Post('execute')
  execute(@Body() dto: ExecuteResponseDto) { return this.service.execute(dto); }

  @Get('actions')
  actions() { return this.service.findAll(); }

  @Get('actions/:id')
  action(@Param('id') id: string) { return this.service.findOne(id); }
}
