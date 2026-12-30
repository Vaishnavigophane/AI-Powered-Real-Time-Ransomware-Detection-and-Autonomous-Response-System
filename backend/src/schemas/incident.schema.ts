import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type IncidentDocument = HydratedDocument<Incident>;

@Schema({ timestamps: true })
export class Incident {
  @Prop({ required: true, unique: true, index: true })
  incidentId!: string;

  @Prop({ required: true })
  title!: string;

  @Prop({ required: true })
  description!: string;

  @Prop({ required: true, index: true })
  severity!: string;

  @Prop({ required: true, index: true })
  status!: string;

  @Prop({ required: true })
  threatType!: string;

  @Prop()
  confidence?: number;

  @Prop()
  modelScore?: number;

  @Prop()
  riskLevel?: string;

  @Prop()
  modelVersion?: string;

  @Prop({ default: 'Sentra AI' })
  source!: string;

  @Prop({ enum: ['real', 'simulation', 'seed'], index: true })
  sourceType?: 'real' | 'simulation' | 'seed';

  @Prop({ required: true, index: true })
  detectedAt!: string;

  @Prop()
  updatedAt?: string;

  @Prop()
  affectedProcess?: string;

  @Prop()
  affectedFile?: string;

  @Prop({ required: true, index: true })
  affectedHost!: string;

  @Prop({ type: [String], default: [] })
  networkIndicators!: string[];

  @Prop({ type: [Object], default: [] })
  timeline!: Array<Record<string, unknown>>;

  @Prop({ type: [String], default: [] })
  responseActions!: string[];

  @Prop()
  assignedUser?: string;

  @Prop()
  resolution?: string;

  @Prop({ type: [String], default: [] })
  notes!: string[];
}

export const IncidentSchema = SchemaFactory.createForClass(Incident);
