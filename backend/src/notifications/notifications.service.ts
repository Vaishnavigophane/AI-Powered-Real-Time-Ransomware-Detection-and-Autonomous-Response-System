import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Model } from 'mongoose';
import { SecurityEventsGateway } from '../common/security-events.gateway';
import { Notification } from '../schemas/notification.schema';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name) private readonly notifications: Model<Notification>,
    private readonly gateway: SecurityEventsGateway,
  ) {}

  findAll() {
    return this.notifications.find().sort({ timestamp: -1 }).limit(100).lean();
  }

  async create(type: string, message: string, severity: string) {
    const notification = await this.notifications.create({
      notificationId: `N-${randomUUID().slice(0, 8).toUpperCase()}`,
      type,
      message,
      severity,
      read: false,
      timestamp: new Date().toISOString(),
    });
    this.gateway.emitEvent('notification:new', notification.toObject());
    return notification;
  }

  async markRead(id: string) {
    const notification = await this.notifications.findOneAndUpdate({ notificationId: id }, { read: true }, { new: true }).lean();
    if (!notification) throw new NotFoundException('Notification not found');
    return notification;
  }
}
