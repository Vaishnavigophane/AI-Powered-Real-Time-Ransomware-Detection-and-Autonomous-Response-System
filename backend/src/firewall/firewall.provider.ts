import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const FIREWALL_PROVIDER = 'FIREWALL_PROVIDER';

export interface FirewallExecutionResult {
  simulation: boolean;
  provider: string;
  applied: boolean;
  ruleName?: string;
  detail: string;
}

export interface FirewallProvider {
  readonly mode: string;
  readonly simulation: boolean;
  readonly apiName: string;
  isAdministrator(): Promise<boolean>;
  block(target: string, port: number, reason: string, ruleName?: string): Promise<FirewallExecutionResult>;
  allow(target: string, port: number, reason: string, ruleName?: string): Promise<FirewallExecutionResult>;
  unblock(target: string, port: number, reason: string, ruleName?: string): Promise<FirewallExecutionResult>;
}

export function isSafeFirewallTarget(value: string): boolean {
  return /^[A-Za-z0-9.:_/-]{1,253}$/.test(value);
}

export function buildRuleName(prefix: string, target: string, port: number): string {
  return `${prefix}_${target.replace(/[^A-Za-z0-9_.-]/g, '_')}_${port}`;
}

export async function checkWindowsAdministrator(): Promise<boolean> {
  if (process.platform !== 'win32') return false;
  try {
    await execFileAsync('net', ['session'], { timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

export class SimulationFirewallProvider implements FirewallProvider {
  readonly mode = 'simulation';
  readonly simulation = true;
  readonly apiName = 'Windows Defender Firewall API (simulation adapter)';

  async isAdministrator(): Promise<boolean> {
    return checkWindowsAdministrator();
  }

  async block(target: string, port: number, reason: string, ruleName?: string): Promise<FirewallExecutionResult> {
    const safeName = ruleName ?? buildRuleName('SentraBlock', target, port);
    return {
      simulation: true,
      provider: this.apiName,
      applied: true,
      ruleName: safeName,
      detail: `Simulated Windows Defender Firewall outbound block rule ${safeName} for ${target}:${port} (${reason}). Host firewall untouched.`,
    };
  }

  async allow(target: string, port: number, reason: string, ruleName?: string): Promise<FirewallExecutionResult> {
    const safeName = ruleName ?? buildRuleName('SentraAllow', target, port);
    return {
      simulation: true,
      provider: this.apiName,
      applied: true,
      ruleName: safeName,
      detail: `Simulated Windows Defender Firewall outbound allow rule ${safeName} for ${target}:${port} (${reason}). Host firewall untouched.`,
    };
  }

  async unblock(target: string, port: number, reason: string, ruleName?: string): Promise<FirewallExecutionResult> {
    const safeName = ruleName ?? buildRuleName('SentraBlock', target, port);
    return {
      simulation: true,
      provider: this.apiName,
      applied: true,
      ruleName: safeName,
      detail: `Simulated Windows Defender Firewall removal of ${safeName} for ${target}:${port} (${reason}). Host firewall untouched.`,
    };
  }
}

/**
 * Real Windows Defender Firewall API adapter via `netsh advfirewall firewall`.
 * Disabled by default; requires:
 *   1. FIREWALL_SIMULATION=false
 *   2. FIREWALL_ENABLE_REAL=true
 *   3. Windows host running with Administrator privileges
 *   4. Explicit user confirmation phrase on every mutating API request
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

  async isAdministrator(): Promise<boolean> {
    return checkWindowsAdministrator();
  }

  private async assertReadyAndAdmin(): Promise<void> {
    if (!this.authorized) {
      throw new ServiceUnavailableException(
        'No real firewall provider is configured; set FIREWALL_SIMULATION=true or authorize FIREWALL_ENABLE_REAL=true on Windows as Admin',
      );
    }
    const admin = await this.isAdministrator();
    if (!admin) {
      throw new ForbiddenException(
        'Administrator privileges are required to modify real Windows Defender Firewall rules.',
      );
    }
  }

  async block(target: string, port: number, reason: string, ruleName?: string): Promise<FirewallExecutionResult> {
    await this.assertReadyAndAdmin();
    if (!isSafeFirewallTarget(target)) {
      throw new ServiceUnavailableException('Invalid firewall target format');
    }
    const safeName = ruleName ?? buildRuleName('SentraBlock', target, port);
    const args = [
      'advfirewall',
      'firewall',
      'add',
      'rule',
      `name=${safeName}`,
      'dir=out',
      'action=block',
      `remoteip=${target}`,
      'protocol=TCP',
      ...(port > 0 ? [`remoteport=${port}`] : []),
      `description=Sentra AI: ${reason.slice(0, 120)}`,
    ];
    await execFileAsync('netsh', args);
    return {
      simulation: false,
      provider: this.apiName,
      applied: true,
      ruleName: safeName,
      detail: `Applied Windows Defender Firewall block rule ${safeName}`,
    };
  }

  async allow(target: string, port: number, reason: string, ruleName?: string): Promise<FirewallExecutionResult> {
    await this.assertReadyAndAdmin();
    if (!isSafeFirewallTarget(target)) {
      throw new ServiceUnavailableException('Invalid firewall target format');
    }
    const safeName = ruleName ?? buildRuleName('SentraAllow', target, port);
    const args = [
      'advfirewall',
      'firewall',
      'add',
      'rule',
      `name=${safeName}`,
      'dir=out',
      'action=allow',
      `remoteip=${target}`,
      'protocol=TCP',
      ...(port > 0 ? [`remoteport=${port}`] : []),
      `description=Sentra AI: ${reason.slice(0, 120)}`,
    ];
    await execFileAsync('netsh', args);
    return {
      simulation: false,
      provider: this.apiName,
      applied: true,
      ruleName: safeName,
      detail: `Applied Windows Defender Firewall allow rule ${safeName}`,
    };
  }

  async unblock(target: string, port: number, reason: string, ruleName?: string): Promise<FirewallExecutionResult> {
    await this.assertReadyAndAdmin();
    if (!isSafeFirewallTarget(target)) {
      throw new ServiceUnavailableException('Invalid firewall target format');
    }
    const safeName = ruleName ?? buildRuleName('SentraBlock', target, port);
    await execFileAsync('netsh', ['advfirewall', 'firewall', 'delete', 'rule', `name=${safeName}`]);
    return {
      simulation: false,
      provider: this.apiName,
      applied: true,
      ruleName: safeName,
      detail: `Removed Windows Defender Firewall rule ${safeName} (${reason})`,
    };
  }
}
