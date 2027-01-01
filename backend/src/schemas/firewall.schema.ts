import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type FirewallRuleDocument = HydratedDocument<FirewallRule>;
export type FirewallEventDocument = HydratedDocument<FirewallEvent>;

@Schema({ timestamps: true })
export class FirewallRule {
  @Prop({ required: true, unique: true, index: true })
  ruleId!: string;

  @Prop({ required: true })
  name!: string;

  @Prop({ required: true, index: true })
  action!: 'block' | 'allow';

  @Prop({ required: true })
  target!: string;

  @Prop({ default: 443 })
  port?: number;

  @Prop({ default: true, index: true })
  enabled!: boolean;

  @Prop({ required: true })
  reason!: string;

  @Prop()
  ttlSeconds?: number;

  @Prop({ index: true })
  expiresAt?: string;

  @Prop({
    enum: ['verified_simulated', 'verified_live', 'expired_cleaned', 'rolled_back', 'failed'],
    default: 'verified_simulated',
    index: true,
  })
  enforcementStatus?: 'verified_simulated' | 'verified_live' | 'expired_cleaned' | 'rolled_back' | 'failed';

  @Prop()
  processName?: string;

  @Prop()
  pid?: number;

  @Prop({ index: true })
  incidentId?: string;

  @Prop()
  rolledBackAt?: string;

  @Prop()
  rollbackReason?: string;
}

@Schema({ timestamps: true })
export class FirewallEvent {
  @Prop({ required: true, unique: true, index: true })
  eventId!: string;

  @Prop({ required: true })
  source!: string;

  @Prop({ required: true })
  destination!: string;

  @Prop({ required: true })
  port!: number;

  @Prop({ required: true, index: true })
  action!: 'blocked' | 'allowed' | 'failed';

  @Prop({ required: true })
  reason!: string;

  @Prop({ required: true })
  simulation!: boolean;

  @Prop({ index: true })
  incidentId?: string;

  @Prop({ required: true, index: true })
  timestamp!: string;
}

export const FirewallRuleSchema = SchemaFactory.createForClass(FirewallRule);
export const FirewallEventSchema = SchemaFactory.createForClass(FirewallEvent);
