import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { PythonAiModule } from '../python-ai/python-ai.module';
import { FirewallRecommendation, FirewallRecommendationSchema } from '../schemas/firewall-recommendation.schema';
import { FirewallEvent, FirewallEventSchema, FirewallRule, FirewallRuleSchema } from '../schemas/firewall.schema';
import { SystemLog, SystemLogSchema } from '../schemas/system-log.schema';
import { FirewallController } from './firewall.controller';
import { FIREWALL_PROVIDER, SimulationFirewallProvider, WindowsDefenderFirewallProvider } from './firewall.provider';
import { FirewallService } from './firewall.service';

@Module({
  imports: [
    ConfigModule,
    PythonAiModule,
    MongooseModule.forFeature([
      { name: FirewallRule.name, schema: FirewallRuleSchema },
      { name: FirewallEvent.name, schema: FirewallEventSchema },
      { name: FirewallRecommendation.name, schema: FirewallRecommendationSchema },
      { name: SystemLog.name, schema: SystemLogSchema },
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
