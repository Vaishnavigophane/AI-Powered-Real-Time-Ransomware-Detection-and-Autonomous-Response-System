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

export class SimulationResponseProvider implements ResponseProvider {
  async execute(dto: ExecuteResponseDto): Promise<ResponseExecution> {
    return {
      status: 'success',
      simulation: true,
      result: `Simulation completed for ${dto.actionType}. No endpoint, file, process, or firewall state was changed.`,
    };
  }
}

export class DisabledResponseProvider implements ResponseProvider {
  async execute(): Promise<ResponseExecution> {
    throw new ServiceUnavailableException('No real response provider is configured; simulated execution is required');
  }
}
