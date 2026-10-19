import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type SystemLogDocument = HydratedDocument<SystemLog>;

@Schema({ timestamps: true })
export class SystemLog {
  @Prop({ required: true, index: true })
  category!: string;

  @Prop({ required: true, index: true })
  severity!: string;

  @Prop({ required: true })
  message!: string;

  @Prop({ type: Object, default: {} })
  metadata!: Record<string, unknown>;

  @Prop({ required: true, index: true })
  timestamp!: string;
}

export const SystemLogSchema = SchemaFactory.createForClass(SystemLog);
