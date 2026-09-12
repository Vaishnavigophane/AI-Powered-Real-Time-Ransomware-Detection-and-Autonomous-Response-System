import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { ResponseController } from './response.controller';
import { ResponseService } from './response.service';
import { Action, ActionSchema } from '../schemas/action.schema';

@Module({
  imports: [
    HttpModule,
    MongooseModule.forFeature([{ name: Action.name, schema: ActionSchema }]),
  ],
  controllers: [ResponseController],
  providers: [ResponseService],
  exports: [ResponseService],
})
export class ResponseModule {}
