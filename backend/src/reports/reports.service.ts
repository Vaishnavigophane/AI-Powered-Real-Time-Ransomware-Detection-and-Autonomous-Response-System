import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { FirewallEvent } from '../schemas/firewall.schema';
import { Incident } from '../schemas/incident.schema';
import { ResponseAction } from '../schemas/response-action.schema';
import { SystemLog } from '../schemas/system-log.schema';

@Injectable()
export class ReportsService {
  constructor(
    @InjectModel(Incident.name) private readonly incidents: Model<Incident>,
    @InjectModel(FirewallEvent.name) private readonly firewallEvents: Model<FirewallEvent>,
    @InjectModel(ResponseAction.name) private readonly actions: Model<ResponseAction>,
    @InjectModel(SystemLog.name) private readonly logs: Model<SystemLog>,
  ) {}

  async list() {
    const [incidents, firewallEvents, responseActions, systemLogs] = await Promise.all([
      this.incidents.countDocuments(),
      this.firewallEvents.countDocuments(),
      this.actions.countDocuments(),
      this.logs.countDocuments(),
    ]);
    return [
      { id: 'security-summary', title: 'Security summary', incidents, firewallEvents, responseActions, systemLogs },
      { id: 'ransomware-readiness', title: 'Ransomware readiness report', incidents },
    ];
  }

  async get(id: string) {
    const reports = await this.list();
    const report = reports.find((item) => item.id === id);
    if (!report) throw new NotFoundException('Report not found');
    return report;
  }
}
