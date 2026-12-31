import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Settings } from '../schemas/settings.schema';
import { UpdateSettingsDto } from './settings.dto';

@Injectable()
export class SettingsService {
  constructor(
    @InjectModel(Settings.name) private readonly settings: Model<Settings>,
    private readonly config: ConfigService,
  ) {}

  get() {
    return this.settings.findOneAndUpdate(
      { key: 'global' },
      {
        $setOnInsert: {
          key: 'global',
          detectionSensitivity: 'balanced',
          autoResponseEnabled: false,
          firewallSimulation: this.config.get<string>('FIREWALL_SIMULATION') !== 'false',
          responseSimulation: this.config.get<string>('RESPONSE_SIMULATION') !== 'false',
          notificationSettings: {
            ransomwareDetected: true,
            processTerminated: true,
            fileQuarantined: true,
            networkIsolated: true,
            firewallBlocked: true,
          },
          systemConfiguration: {
            modelVersion: 'mlran-ransomware-v1',
            dataset: 'MLRan (Zenodo 23403681, CC BY 4.0)',
            ragProvider: this.config.get<string>('LLM_PROVIDER') ?? 'langchain-faiss-ollama',
          },
        },
      },
      { upsert: true, new: true },
    ).lean();
  }

  update(dto: UpdateSettingsDto) {
    return this.settings.findOneAndUpdate({ key: 'global' }, dto, { upsert: true, new: true }).lean();
  }
}
