import { ServiceUnavailableException } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const FIREWALL_PROVIDER = 'FIREWALL_PROVIDER';

export interface FirewallExecutionResult {
  simulation: boolean;
  provider: string;
  applied: boolean;
  detail: string;
}

export interface FirewallProvider {
  readonly mode: string;
  readonly simulation: boolean;
  readonly apiName: string;
  block(target: string, port: number, reason: string): Promise<FirewallExecutionResult>;
  unblock(target: string, port: number, reason: string): Promise<FirewallExecutionResult>;
}

export class SimulationFirewallProvider implements FirewallProvider {
  readonly mode = 'simulation';
  readonly simulation = true;
  readonly apiName = 'Windows Defender Firewall API (simulation adapter)';

  async block(target: string, port: number, reason: string): Promise<FirewallExecutionResult> {
    return {
      simulation: true,
      provider: this.apiName,
      applied: true,
      detail: `Simulated Windows Defender Firewall outbound block rule for ${target}:${port} (${reason}). Host firewall untouched.`,
    };
  }

  async unblock(target: string, port: number, reason: string): Promise<FirewallExecutionResult> {
    return {
      simulation: true,
      provider: this.apiName,
      applied: true,
      detail: `Simulated Windows Defender Firewall unblock for ${target}:${port} (${reason}). Host firewall untouched.`,
    };
  }
}

function isSafeFirewallTarget(value: string): boolean {
  return /^[A-Za-z0-9.:_-]{1,253}$/.test(value);
}

/**
 * Real Windows Defender Firewall API adapter via `netsh advfirewall firewall`.
 * Disabled by default; requires BOTH FIREWALL_SIMULATION=false AND FIREWALL_ENABLE_REAL=true
 * on a Windows host running with Administrator privileges.
 */
export class WindowsDefenderFirewallProvider implements FirewallProvider {
  readonly mode: string;
  readonly simulation = false;
  readonly apiName = 'Windows Defender Firewall API (netsh advfirewall)';
  private readonly authorized: boolean;

  constructor(authorized: boolean) {
    this.authorized = authorized && process.platform === 'win32';
    this.mode = this.authorized ? 'windows-defender-firewall-live' : 'disabled-provider-not-configured';
  }

  async block(target: string, port: number, reason: string): Promise<FirewallExecutionResult> {
    if (!this.authorized) {
      throw new ServiceUnavailableException(
        'No real firewall provider is configured; set FIREWALL_SIMULATION=true or explicitly authorize FIREWALL_ENABLE_REAL=true on Windows as Admin',
      );
    }
    if (!isSafeFirewallTarget(target)) {
      throw new ServiceUnavailableException('Invalid firewall target format');
    }
    const ruleName = `SentraBlock_${target.replace(/[^A-Za-z0-9_.-]/g, '_')}_${port}`;
    await execFileAsync('netsh', [
      'advfirewall',
      'firewall',
      'add',
      'rule',
      `name=${ruleName}`,
      'dir=out',
      'action=block',
      `remoteip=${target}`,
      'protocol=TCP',
      `remoteport=${port}`,
      `description=Sentra AI: ${reason.slice(0, 120)}`,
    ]);
    return {
      simulation: false,
      provider: this.apiName,
      applied: true,
      detail: `Applied Windows Defender Firewall rule ${ruleName}`,
    };
  }

  async unblock(target: string, port: number, reason: string): Promise<FirewallExecutionResult> {
    if (!this.authorized) {
      throw new ServiceUnavailableException(
        'No real firewall provider is configured; set FIREWALL_SIMULATION=true or explicitly authorize FIREWALL_ENABLE_REAL=true on Windows as Admin',
      );
    }
    if (!isSafeFirewallTarget(target)) {
      throw new ServiceUnavailableException('Invalid firewall target format');
    }
    const ruleName = `SentraBlock_${target.replace(/[^A-Za-z0-9_.-]/g, '_')}_${port}`;
    await execFileAsync('netsh', ['advfirewall', 'firewall', 'delete', 'rule', `name=${ruleName}`]);
    return {
      simulation: false,
      provider: this.apiName,
      applied: true,
      detail: `Removed Windows Defender Firewall rule ${ruleName} (${reason})`,
    };
  }
}
