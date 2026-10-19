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

  @Prop({ default: true, index: true })
  enabled!: boolean;

  @Prop({ required: true })
  reason!: string;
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
  action!: 'blocked' | 'allowed';

  @Prop({ required: true })
  reason!: string;

  @Prop({ required: true })
  simulation!: boolean;

  @Prop({ required: true, index: true })
  timestamp!: string;
}

export const FirewallRuleSchema = SchemaFactory.createForClass(FirewallRule);
export const FirewallEventSchema = SchemaFactory.createForClass(FirewallEvent);
