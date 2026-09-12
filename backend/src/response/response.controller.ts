import { Controller, Post, Get, Body, Query } from '@nestjs/common';
import { ResponseService } from './response.service';

class ExecuteDto { detection_result: any; events: any[]; }
class KillDto { pid: number; }
class QuarantineDto { file_path: string; }
class BlockIpDto { ip: string; }

@Controller('response')
export class ResponseController {
  constructor(private readonly responseService: ResponseService) {}

  @Post('execute')
  execute(@Body() body: ExecuteDto) {
    return this.responseService.executeResponse(body.detection_result, body.events);
  }

  @Post('kill')
  kill(@Body() body: KillDto) {
    return this.responseService.killProcess(body.pid);
  }

  @Post('quarantine')
  quarantine(@Body() body: QuarantineDto) {
    return this.responseService.quarantineFile(body.file_path);
  }

  @Post('block-ip')
  blockIp(@Body() body: BlockIpDto) {
    return this.responseService.blockIp(body.ip);
  }

  @Post('isolate')
  isolate() {
    return this.responseService.isolateNetwork();
  }

  @Get('actions')
  getActions(@Query('limit') limit = 50) {
    return this.responseService.getActions(+limit);
  }
}
