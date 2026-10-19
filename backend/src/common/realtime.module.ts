import { Global, Module } from '@nestjs/common';
import { SecurityEventsGateway } from './security-events.gateway';

@Global()
@Module({
  providers: [SecurityEventsGateway],
  exports: [SecurityEventsGateway],
})
export class RealtimeModule {}
