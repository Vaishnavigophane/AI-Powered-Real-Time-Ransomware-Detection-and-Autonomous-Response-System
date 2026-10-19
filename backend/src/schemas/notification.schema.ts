import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type NotificationDocument = HydratedDocument<Notification>;

@Schema({ timestamps: true })
export class Notification {
  @Prop({ required: true, unique: true, index: true })
  notificationId!: string;

  @Prop({ required: true, index: true })
  type!: string;

  @Prop({ required: true })
  message!: string;

  @Prop({ required: true, index: true })
  severity!: string;

  @Prop({ default: false, index: true })
  read!: boolean;

  @Prop({ required: true, index: true })
  timestamp!: string;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);
