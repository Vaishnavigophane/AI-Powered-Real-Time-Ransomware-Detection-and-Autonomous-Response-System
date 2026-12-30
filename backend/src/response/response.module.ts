import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ResponseAction, ResponseActionSchema } from '../schemas/response-action.schema';
import { ResponseController } from './response.controller';
import { ResponseService } from './response.service';
import { DisabledResponseProvider, RESPONSE_PROVIDER, SimulationResponseProvider } from './response.provider';

@Module({
  imports: [ConfigModule, MongooseModule.forFeature([{ name: ResponseAction.name, schema: ResponseActionSchema }])],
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
