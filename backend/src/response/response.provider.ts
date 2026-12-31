import { ServiceUnavailableException } from '@nestjs/common';
import { ExecuteResponseDto } from './response.dto';

export const RESPONSE_PROVIDER = 'RESPONSE_PROVIDER';

export interface ResponseExecution {
  status: 'success';
  simulation: boolean;
  result: string;
}

export interface ResponseProvider {
  execute(dto: ExecuteResponseDto): Promise<ResponseExecution>;
}

const SIMULATION_MESSAGES: Record<ExecuteResponseDto['actionType'], (target: string) => string> = {
  terminate_process: (t) => `Simulated termination of process "${t}". No endpoint, file, process, or firewall state was changed.`,
  quarantine_file: (t) => `Simulated quarantine move for "${t}". No endpoint, file, process, or firewall state was changed.`,
  isolate_network: (t) => `Simulated network isolation applied for "${t}". No endpoint, file, process, or firewall state was changed.`,
  block_network: (t) => `Simulated outbound network block recorded for "${t}". No endpoint, file, process, or firewall state was changed.`,
  isolate_endpoint: (t) => `Simulated endpoint containment recorded for "${t}". No endpoint, file, process, or firewall state was changed.`,
  create_firewall_rule: (t) => `Simulated firewall block rule staged for "${t}". No endpoint, file, process, or firewall state was changed.`,
  notify_user: (t) => `Security alert notification dispatched for "${t}" (simulation). No endpoint, file, process, or firewall state was changed.`,
};

export class SimulationResponseProvider implements ResponseProvider {
  async execute(dto: ExecuteResponseDto): Promise<ResponseExecution> {
    const formatter = SIMULATION_MESSAGES[dto.actionType];
    return {
      status: 'success',
      simulation: true,
      result: formatter
        ? formatter(dto.target)
        : `Simulation completed for ${dto.actionType}. No endpoint, file, process, or firewall state was changed.`,
    };
  }
}

export class DisabledResponseProvider implements ResponseProvider {
  async execute(): Promise<ResponseExecution> {
    throw new ServiceUnavailableException('No real response provider is configured; simulated execution is required');
  }
}
