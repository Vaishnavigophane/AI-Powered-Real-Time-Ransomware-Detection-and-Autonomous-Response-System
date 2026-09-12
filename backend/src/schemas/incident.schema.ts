import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true })
export class Incident extends Document {
  @Prop({ required: true })
  label: string;

  @Prop({ required: true })
  confidence: number;

  @Prop({ required: true })
  is_ransomware: boolean;

  @Prop({ type: Object })
  votes: Record<string, any>;

  @Prop({ type: [Number] })
  features: number[];

  @Prop({ type: Object })
  explanation: Record<string, any>;

  @Prop({ default: 0 })
  event_count: number;
}

export const IncidentSchema = SchemaFactory.createForClass(Incident);
