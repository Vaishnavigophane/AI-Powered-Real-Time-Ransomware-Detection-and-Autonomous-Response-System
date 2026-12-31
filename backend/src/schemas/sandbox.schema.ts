import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type SandboxRunDocument = HydratedDocument<SandboxRun>;
export type SandboxEventDocument = HydratedDocument<SandboxEvent>;

@Schema({ timestamps: true })
export class SandboxRun {
  @Prop({ required: true, unique: true, index: true })
  runId!: string;

  @Prop({ required: true, index: true })
  scenario!: string;

  @Prop()
  scenarioDescription?: string;

  @Prop({ required: true })
  targetName!: string;

  @Prop({ required: true, index: true })
  host!: string;

  @Prop({ required: true, index: true })
  status!: 'completed' | 'failed';

  @Prop({ default: true })
  simulation!: boolean;

  @Prop({ required: true })
  startedAt!: string;

  @Prop({ required: true })
  completedAt!: string;

  @Prop({ required: true })
  durationMs!: number;

  @Prop({ type: Object, default: {} })
  summary!: Record<string, unknown>;

  @Prop({ type: Object, default: {} })
  features!: Record<string, unknown>;

  @Prop({ type: [Object], default: [] })
  networkSummary!: Array<Record<string, unknown>>;

  @Prop({ type: Object, default: {} })
  isolation!: Record<string, unknown>;

  @Prop({ type: Object, default: {} })
  aiAnalysis!: Record<string, unknown>;

  @Prop({ index: true })
  threatScore?: number;

  @Prop({ index: true })
  riskLevel?: string;

  @Prop()
  scoringMode?: string;

  @Prop()
  incidentId?: string;

  @Prop()
  detectionId?: string;

  @Prop({ type: [String], default: [] })
  recommendationIds!: string[];

  @Prop({ type: [String], default: [] })
  responseActionIds!: string[];
}

@Schema({ timestamps: true })
export class SandboxEvent {
  @Prop({ required: true, unique: true, index: true })
  eventId!: string;

  @Prop({ required: true, index: true })
  runId!: string;

  @Prop({ required: true, enum: ['file', 'process', 'network'], index: true })
  category!: 'file' | 'process' | 'network';

  @Prop({ required: true, index: true })
  eventType!: string;

  @Prop({ required: true, index: true })
  severity!: string;

  @Prop({ required: true })
  message!: string;

  @Prop({ type: Object, default: {} })
  metadata!: Record<string, unknown>;

  @Prop({ default: true })
  simulated!: boolean;

  @Prop({ required: true, index: true })
  timestamp!: string;
}

export const SandboxRunSchema = SchemaFactory.createForClass(SandboxRun);
export const SandboxEventSchema = SchemaFactory.createForClass(SandboxEvent);
