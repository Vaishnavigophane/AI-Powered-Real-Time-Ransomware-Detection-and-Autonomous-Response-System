import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ResponseAction, ResponseActionSchema } from '../schemas/response-action.schema';
import { SystemLog, SystemLogSchema } from '../schemas/system-log.schema';
import { ResponseController } from './response.controller';
import { DisabledResponseProvider, RESPONSE_PROVIDER, SimulationResponseProvider } from './response.provider';
import { ResponseService } from './response.service';

@Module({
  imports: [
    ConfigModule,
    MongooseModule.forFeature([
      { name: ResponseAction.name, schema: ResponseActionSchema },
      { name: SystemLog.name, schema: SystemLogSchema },
    ]),
  ],
  controllers: [ResponseController],
  providers: [
    ResponseService,
    {
      provide: RESPONSE_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => config.get<string>('RESPONSE_SIMULATION') === 'false'
        ? new DisabledResponseProvider()
        : new SimulationResponseProvider(),
    },
  ],
  exports: [ResponseService],
})
export class ResponseModule {}
