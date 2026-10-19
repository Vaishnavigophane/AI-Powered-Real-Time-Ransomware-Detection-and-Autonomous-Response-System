import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({ namespace: '/ws/security-events', cors: { origin: '*' } })
export class SecurityEventsGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(SecurityEventsGateway.name);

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

  emitEvent(event: string, payload: unknown) {
    this.server?.emit(event, payload);
  }

  @SubscribeMessage('security:ping')
  ping(@MessageBody() body: unknown, @ConnectedSocket() client: Socket) {
    client.emit('security:pong', { ok: true, received: body, timestamp: new Date().toISOString() });
  }
}
