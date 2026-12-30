import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { SecurityEventsGateway } from './security-events.gateway';
import { User, UserSchema } from '../schemas/user.schema';
import { jwtSecret } from './jwt-secret';

@Global()
@Module({
  imports: [
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: jwtSecret(config),
      }),
    }),
  ],
  providers: [SecurityEventsGateway],
  exports: [SecurityEventsGateway],
})
export class RealtimeModule {}
