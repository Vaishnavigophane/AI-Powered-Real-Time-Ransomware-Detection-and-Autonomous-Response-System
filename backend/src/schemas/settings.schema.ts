import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type SettingsDocument = HydratedDocument<Settings>;

@Schema({ timestamps: true })
export class Settings {
  @Prop({ required: true, unique: true, default: 'global' })
  key!: string;

  @Prop({ default: 'balanced' })
  detectionSensitivity!: string;

  @Prop({ default: false })
  autoResponseEnabled!: boolean;

  @Prop({ default: true })
  firewallSimulation!: boolean;

  @Prop({ default: true })
  responseSimulation!: boolean;

  @Prop({ type: Object, default: {} })
  notificationSettings!: Record<string, boolean>;

  @Prop({ type: Object, default: {} })
  systemConfiguration!: Record<string, unknown>;
}

export const SettingsSchema = SchemaFactory.createForClass(Settings);
