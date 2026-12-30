import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Role } from '../common/enums';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User } from '../schemas/user.schema';
import { jwtSecret } from '../common/jwt-secret';

export interface JwtUser {
  sub: string;
  username: string;
  role: Role;
  tokenVersion: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService, @InjectModel(User.name) private readonly users: Model<User>) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: jwtSecret(config),
    });
  }

  async validate(payload: JwtUser): Promise<JwtUser> {
    const user = await this.users.findById(payload.sub).select('username role tokenVersion').lean();
    if (!user || (user.tokenVersion ?? 0) !== payload.tokenVersion) throw new UnauthorizedException('Token revoked');
    return { ...payload, username: user.username, role: user.role };
  }
}
