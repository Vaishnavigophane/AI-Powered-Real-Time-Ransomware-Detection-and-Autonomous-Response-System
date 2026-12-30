import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { FirewallEvent, FirewallEventSchema, FirewallRule, FirewallRuleSchema } from '../schemas/firewall.schema';
import { FirewallController } from './firewall.controller';
import { FirewallService } from './firewall.service';
import { FIREWALL_PROVIDER, SimulationFirewallProvider, WindowsDefenderFirewallProvider } from './firewall.provider';

@Module({
  imports: [
    ConfigModule,
    MongooseModule.forFeature([
      { name: FirewallRule.name, schema: FirewallRuleSchema },
      { name: FirewallEvent.name, schema: FirewallEventSchema },
    ]),
  ],
  controllers: [FirewallController],
  providers: [
    FirewallService,
    {
      provide: FIREWALL_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const sim = config.get<string>('FIREWALL_SIMULATION') !== 'false';
        const allowReal = config.get<string>('FIREWALL_ENABLE_REAL') === 'true';
        return sim ? new SimulationFirewallProvider() : new WindowsDefenderFirewallProvider(allowReal);
      },
    },
  ],
  exports: [FirewallService],
})
export class FirewallModule {}
