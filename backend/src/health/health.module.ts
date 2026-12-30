import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { HealthController } from './health.controller';

@Module({
  imports: [ConfigModule, MongooseModule],
  controllers: [HealthController],
})
export class HealthModule {}
