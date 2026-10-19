import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Model } from 'mongoose';
import { Role } from '../common/enums';
import { User } from '../schemas/user.schema';
import { LoginDto, RegisterDto } from './dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.users.findOne({ $or: [{ username: dto.username }, { email: dto.email }] });
    if (existing) throw new ConflictException('Username or email already exists');

    const user = await this.users.create({
      username: dto.username,
      email: dto.email,
      displayName: dto.displayName,
      role: dto.role ?? Role.SecurityUser,
      passwordHash: await bcrypt.hash(dto.password, 12),
    });
    return this.issueToken(user);
  }

  async login(dto: LoginDto) {
    const user = await this.users.findOne({ username: dto.username });
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid username or password');
    }
    return this.issueToken(user);
  }

  me(userId: string) {
    return this.users.findById(userId).select('-passwordHash').lean();
  }

  private issueToken(user: User & { _id: unknown }) {
    const payload = { sub: String(user._id), username: user.username, role: user.role };
    return {
      accessToken: this.jwt.sign(payload),
      user: {
        id: String(user._id),
        username: user.username,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
      },
    };
  }
}
