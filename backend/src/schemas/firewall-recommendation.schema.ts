import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type FirewallRecommendationDocument = HydratedDocument<FirewallRecommendation>;

@Schema({ timestamps: true })
export class FirewallRecommendation {
  @Prop({ required: true, unique: true, index: true })
  recommendationId!: string;

  @Prop({ required: true, index: true })
  ip!: string;

  @Prop({ required: true, default: 443 })
  port!: number;

  @Prop()
  domain?: string;

  @Prop({ required: true })
  threatScore!: number;

  @Prop({ required: true, index: true })
  severity!: string;

  @Prop({ required: true })
  reason!: string;

  @Prop({ required: true })
  recommendedRuleName!: string;

  @Prop({ required: true, enum: ['pending', 'approved_simulated', 'approved_live', 'dismissed'], default: 'pending', index: true })
  status!: 'pending' | 'approved_simulated' | 'approved_live' | 'dismissed';

  @Prop({ default: true })
  requiresAuthorizationForRealFirewall!: boolean;

  @Prop({ index: true })
  incidentId?: string;

  @Prop({ index: true })
  sandboxRunId?: string;

  @Prop()
  decidedBy?: string;

  @Prop()
  decidedAt?: string;

  @Prop({ required: true, index: true })
  createdAtIso!: string;
}

export const FirewallRecommendationSchema = SchemaFactory.createForClass(FirewallRecommendation);
