import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true })
export class Action extends Document {
  @Prop({ required: true })
  action: string;

  @Prop({ required: true })
  status: string;

  @Prop()
  detail: string;

  @Prop({ type: Object })
  metadata: Record<string, any>;
}

export const ActionSchema = SchemaFactory.createForClass(Action);
