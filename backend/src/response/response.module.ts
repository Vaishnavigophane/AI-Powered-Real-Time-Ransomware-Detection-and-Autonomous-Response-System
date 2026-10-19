import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ResponseAction, ResponseActionSchema } from '../schemas/response-action.schema';
import { ResponseController } from './response.controller';
import { ResponseService } from './response.service';

@Module({
  imports: [ConfigModule, MongooseModule.forFeature([{ name: ResponseAction.name, schema: ResponseActionSchema }])],
  controllers: [ResponseController],
  providers: [ResponseService],
})
export class ResponseModule {}
