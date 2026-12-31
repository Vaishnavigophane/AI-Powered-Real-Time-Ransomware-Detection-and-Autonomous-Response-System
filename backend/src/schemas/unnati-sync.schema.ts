import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type UnnatiSyncLogDocument = HydratedDocument<UnnatiSyncLog>;

@Schema({ timestamps: true })
export class UnnatiSyncLog {
  @Prop({ required: true, unique: true, index: true })
  syncId!: string;

  @Prop({ required: true, enum: ['connection_test', 'report_sync'], index: true })
  operation!: 'connection_test' | 'report_sync';

  @Prop({ required: true, enum: ['staged_placeholder', 'success', 'skipped_disabled', 'failed'], index: true })
  status!: 'staged_placeholder' | 'success' | 'skipped_disabled' | 'failed';

  @Prop({ required: true })
  targetSummary!: string;

  @Prop({ required: true })
  message!: string;

  @Prop({ type: Object, default: {} })
  metadata!: Record<string, unknown>;

  @Prop({ required: true, index: true })
  timestamp!: string;
}

export const UnnatiSyncLogSchema = SchemaFactory.createForClass(UnnatiSyncLog);
