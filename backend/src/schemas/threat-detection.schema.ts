import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ThreatDetectionDocument = HydratedDocument<ThreatDetection>;

@Schema({ timestamps: true })
export class ThreatDetection {
  @Prop({ required: true, unique: true, index: true })
  detectionId!: string;

  @Prop({ required: true, index: true })
  host!: string;

  @Prop({ required: true })
  model!: string;

  @Prop({ required: true })
  prediction!: string;

  @Prop()
  probability?: number;

  @Prop()
  confidence?: number;

  @Prop()
  modelScore?: number;

  @Prop()
  scoreMeaning?: string;

  @Prop({ index: true })
  riskLevel?: string;

  @Prop()
  modelVersion?: string;

  @Prop({ required: true })
  threatType!: string;

  @Prop({ required: true, index: true })
  severity!: string;

  @Prop({ type: Object, required: true })
  features!: Record<string, unknown>;

  @Prop({ default: 'backend', index: true })
  source!: string;

  @Prop({ enum: ['real', 'simulation', 'seed'], default: 'seed', index: true })
  sourceType!: 'real' | 'simulation' | 'seed';

  @Prop({ type: [Object], default: [] })
  contributingFeatures!: Array<Record<string, unknown>>;

  @Prop()
  recommendedResponse?: string;

  @Prop({ required: true, index: true })
  timestamp!: string;

  @Prop()
  detectionTimestamp?: string;
}

export const ThreatDetectionSchema = SchemaFactory.createForClass(ThreatDetection);
