import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { FirewallEvent, FirewallEventSchema, FirewallRule, FirewallRuleSchema } from '../schemas/firewall.schema';
import { FirewallController } from './firewall.controller';
import { FirewallService } from './firewall.service';

@Module({
  imports: [
    ConfigModule,
    MongooseModule.forFeature([
      { name: FirewallRule.name, schema: FirewallRuleSchema },
      { name: FirewallEvent.name, schema: FirewallEventSchema },
    ]),
  ],
  controllers: [FirewallController],
  providers: [FirewallService],
  exports: [FirewallService],
})
export class FirewallModule {}
