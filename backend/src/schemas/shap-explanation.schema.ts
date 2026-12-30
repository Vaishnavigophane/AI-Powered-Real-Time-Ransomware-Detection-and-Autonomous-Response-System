import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ShapExplanationDocument = HydratedDocument<ShapExplanation>;

@Schema({ timestamps: true })
export class ShapExplanation {
  @Prop({ required: true, index: true })
  incidentId!: string;

  @Prop({ required: true })
  prediction!: string;

  @Prop({ type: [Object], default: [] })
  features!: Array<{
    feature: string;
    value: unknown;
    shapValue: number | null;
    impact: string;
    importance: number;
    direction: 'positive' | 'negative';
  }>;
}

export const ShapExplanationSchema = SchemaFactory.createForClass(ShapExplanation);
