import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ResponseActionDocument = HydratedDocument<ResponseAction>;

@Schema({ timestamps: true })
export class ResponseAction {
  @Prop({ required: true, unique: true, index: true })
  actionId!: string;

  @Prop({ index: true })
  incidentId?: string;

  @Prop({ required: true, index: true })
  actionType!: string;

  @Prop({ required: true })
  target!: string;

  @Prop({ required: true })
  reason!: string;

  @Prop({ required: true, index: true })
  status!: 'success' | 'pending' | 'failed';

  @Prop({ required: true })
  startedAt!: string;

  @Prop()
  completedAt?: string;

  @Prop()
  result?: string;

  @Prop({ required: true })
  simulation!: boolean;
}

export const ResponseActionSchema = SchemaFactory.createForClass(ResponseAction);
