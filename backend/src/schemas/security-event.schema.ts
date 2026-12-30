import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type SecurityEventDocument = HydratedDocument<SecurityEvent>;

@Schema({ timestamps: true })
export class SecurityEvent {
  @Prop({ required: true, unique: true, index: true })
  eventId!: string;

  @Prop({ required: true, index: true })
  eventType!: string;

  @Prop({ index: true })
  endpointId?: string;

  @Prop({ required: true, index: true })
  severity!: string;

  @Prop({ required: true })
  host!: string;

  @Prop({ required: true })
  message!: string;

  @Prop({ default: 'backend', index: true })
  source!: string;

  @Prop({ enum: ['real', 'simulation', 'seed'], default: 'seed', index: true })
  sourceType!: 'real' | 'simulation' | 'seed';

  @Prop({ type: Object, default: {} })
  metadata!: Record<string, unknown>;

  @Prop({ required: true, index: true })
  timestamp!: string;
}

export const SecurityEventSchema = SchemaFactory.createForClass(SecurityEvent);
