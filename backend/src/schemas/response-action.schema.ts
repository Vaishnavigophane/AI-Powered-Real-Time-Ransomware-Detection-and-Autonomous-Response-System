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

  @Prop({
    required: true,
    enum: ['success', 'pending', 'pending_authorization', 'failed', 'rejected'],
    index: true,
  })
  status!: 'success' | 'pending' | 'pending_authorization' | 'failed' | 'rejected';

  @Prop({ required: true })
  startedAt!: string;

  @Prop()
  completedAt?: string;

  @Prop()
  result?: string;

  @Prop({ required: true })
  simulation!: boolean;

  @Prop({ default: false })
  requiresAuthorization!: boolean;

  @Prop()
  threatScore?: number;

  @Prop()
  explanation?: string;

  @Prop()
  firewallRecommendationId?: string;

  @Prop()
  authorizedBy?: string;

  @Prop()
  authorizedAt?: string;
}

export const ResponseActionSchema = SchemaFactory.createForClass(ResponseAction);
