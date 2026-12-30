import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Model } from 'mongoose';
import { Role } from '../common/enums';
import { User } from '../schemas/user.schema';
import { SecurityEventsGateway } from '../common/security-events.gateway';
import { LoginDto, RegisterDto, UpdateUserRoleDto } from './dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    private readonly jwt: JwtService,
    private readonly gateway: SecurityEventsGateway,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.users.findOne({ $or: [{ username: dto.username }, { email: dto.email }] });
    if (existing) throw new ConflictException('Username or email already exists');

    const user = await this.users.create({
      username: dto.username,
      email: dto.email,
      displayName: dto.displayName,
      role: Role.Viewer,
      tokenVersion: 0,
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

  async refresh(refreshToken: string) {
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; tokenVersion: number; tokenUse: string }>(refreshToken);
      if (payload.tokenUse !== 'refresh') throw new Error('Invalid token type');
      const user = await this.users.findOneAndUpdate(
        { _id: payload.sub, tokenVersion: payload.tokenVersion },
        { $inc: { tokenVersion: 1 } },
        { new: true },
      );
      if (!user) throw new Error('Revoked token');
      this.gateway.disconnectUser(String(user._id));
      return this.issueToken(user);
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async logout(userId: string) {
    await this.users.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
    this.gateway.disconnectUser(userId);
    return { success: true };
  }

  me(userId: string) {
    return this.users.findById(userId).select('-passwordHash').lean();
  }

  listUsers() {
    return this.users.find().select('username email displayName role createdAt').sort({ createdAt: -1 }).lean();
  }

  async updateUserRole(userId: string, dto: UpdateUserRoleDto) {
    const user = await this.users.findByIdAndUpdate(userId, { role: dto.role, $inc: { tokenVersion: 1 } }, { new: true })
      .select('-passwordHash').lean();
    if (!user) throw new NotFoundException('User not found');
    this.gateway.disconnectUser(userId);
    return user;
  }

  private issueToken(user: User & { _id: unknown }) {
    const payload = { sub: String(user._id), username: user.username, role: user.role, tokenVersion: user.tokenVersion ?? 0 };
    return {
      accessToken: this.jwt.sign(payload, { expiresIn: '15m' }),
      refreshToken: this.jwt.sign({ ...payload, tokenUse: 'refresh' }, { expiresIn: '7d' }),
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
