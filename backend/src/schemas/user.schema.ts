import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { Role } from '../common/enums';

export type UserDocument = HydratedDocument<User>;

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, unique: true, index: true })
  username!: string;

  @Prop({ required: true, unique: true, index: true })
  email!: string;

  @Prop({ required: true })
  passwordHash!: string;

  @Prop({ required: true })
  displayName!: string;

  @Prop({ enum: Object.values(Role), default: Role.Viewer, index: true })
  role!: Role;

  @Prop({ default: 0, min: 0 })
  tokenVersion!: number;
}

export const UserSchema = SchemaFactory.createForClass(User);
