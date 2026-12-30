import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import {
  ConnectedSocket,
  OnGatewayDisconnect,
  OnGatewayInit,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import { Model } from 'mongoose';
import { User } from '../schemas/user.schema';

const socketOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(',').map((origin) => origin.trim()).filter(Boolean);

@WebSocketGateway({ namespace: '/ws/security-events', cors: { origin: socketOrigins } })
export class SecurityEventsGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Namespace;

  private readonly logger = new Logger(SecurityEventsGateway.name);

  constructor(
    private readonly jwt: JwtService,
    @InjectModel(User.name) private readonly users: Model<User>,
  ) {}

  afterInit(server: Namespace) {
    server.use((client, next) => {
      void this.authenticate(client, next);
    });
  }

  private async authenticate(client: Socket, next: (error?: Error) => void) {
    const token = client.handshake.auth?.token;
    if (typeof token !== 'string' || !token) {
      next(new Error('Authentication required'));
      return;
    }
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; tokenVersion: number; exp?: number }>(token);
      const user = await this.users.findById(payload.sub).select('username role tokenVersion').lean();
      if (!user || (user.tokenVersion ?? 0) !== payload.tokenVersion) {
        next(new Error('Invalid or revoked token'));
        return;
      }
      client.data.user = { sub: String(user._id), username: user.username, role: user.role };
      if (payload.exp) {
        client.data.expiryTimer = setTimeout(() => client.disconnect(true), Math.max(0, payload.exp * 1000 - Date.now()));
      }
      next();
    } catch {
      next(new Error('Invalid or expired token'));
    }
  }

  handleConnection(client: Socket) {
    this.logger.log(`Security event socket connected: ${client.id}`);
    client.emit('security:event', {
      id: `SOCKET-${Date.now()}`,
      type: 'system',
      message: 'Connected to Sentra security event stream',
      severity: 'info',
      timestamp: new Date().toISOString(),
    });
  }

  handleDisconnect(client: Socket) {
    if (client.data.expiryTimer) clearTimeout(client.data.expiryTimer as NodeJS.Timeout);
  }

  disconnectUser(userId: string) {
    for (const client of this.server?.sockets.values() ?? []) {
      if (client.data.user?.sub === userId) client.disconnect(true);
    }
  }

  emitEvent(event: string, payload: unknown) {
    this.server?.emit(event, payload);
  }

  @SubscribeMessage('security:ping')
  ping(@MessageBody() body: unknown, @ConnectedSocket() client: Socket) {
    client.emit('security:pong', { ok: true, received: body, timestamp: new Date().toISOString() });
  }
}
