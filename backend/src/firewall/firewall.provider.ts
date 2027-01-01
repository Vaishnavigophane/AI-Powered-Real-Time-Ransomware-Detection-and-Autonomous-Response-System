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
  verifyRuleExists(ruleName: string): Promise<boolean>;
}

export function isSafeFirewallTarget(value: string): boolean {
  return /^[A-Za-z0-9.:_/-]{1,253}$/.test(value);
}

export function buildRuleName(prefix: string, target: string, port: number): string {
  return `${prefix}_${target.replace(/[^A-Za-z0-9_.-]/g, '_')}_${port}`;
}

export function ensureSentraRuleName(prefix: 'SentraBlock' | 'SentraAllow', rawName: string | undefined, target: string, port: number): string {
  if (!rawName || !rawName.trim()) {
    return buildRuleName(prefix, target, port);
  }
  const sanitized = rawName.trim().replace(/[^A-Za-z0-9_.-]/g, '_');
  if (sanitized.startsWith('SentraBlock_') || sanitized.startsWith('SentraAllow_')) {
    return sanitized;
  }
  return `${prefix}_${sanitized}`;
}

export function isSentraOwnedRuleName(ruleName: string): boolean {
  return ruleName.startsWith('SentraBlock_') || ruleName.startsWith('SentraAllow_');
}

export function isProtectedOrReservedIp(ip: string): { protected: boolean; reason?: string } {
  const clean = ip.trim().toLowerCase();
  if (clean === 'localhost' || clean === '::1' || clean === '::' || clean === '0.0.0.0') {
    return { protected: true, reason: 'loopback/unspecified host' };
  }
  if (clean.includes(':')) {
    if (clean.startsWith('fc') || clean.startsWith('fd')) {
      return { protected: true, reason: 'IPv6 unique local address (fc00::/7)' };
    }
    if (clean.startsWith('fe80:')) {
      return { protected: true, reason: 'IPv6 link-local (fe80::/10)' };
    }
    if (clean.startsWith('ff')) {
      return { protected: true, reason: 'IPv6 multicast (ff00::/8)' };
    }
    return { protected: false };
  }
  const m = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return { protected: false };
  const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (a === 0) return { protected: true, reason: 'unspecified network (0.0.0.0/8)' };
  if (a === 127) return { protected: true, reason: 'loopback (127.0.0.0/8)' };
  if (a === 10) return { protected: true, reason: 'private LAN (10.0.0.0/8)' };
  if (a === 100 && b >= 64 && b <= 127) return { protected: true, reason: 'CGNAT shared space (100.64.0.0/10)' };
  if (a === 192 && b === 168) return { protected: true, reason: 'private LAN (192.168.0.0/16)' };
  if (a === 172 && b >= 16 && b <= 31) return { protected: true, reason: 'private LAN (172.16.0.0/12)' };
  if (a === 169 && b === 254) return { protected: true, reason: 'link-local (169.254.0.0/16)' };
  if (a === 198 && (b === 18 || b === 19)) return { protected: true, reason: 'benchmarking range (198.18.0.0/15)' };
  if (a >= 224 && a <= 239) return { protected: true, reason: 'multicast (224.0.0.0/4)' };
  if (a >= 240) return { protected: true, reason: 'reserved/broadcast (240.0.0.0/4)' };
  if (a === 192 && b === 0 && c === 2) return { protected: true, reason: 'RFC 5737 TEST-NET-1 documentation range' };
  if (a === 198 && b === 51 && c === 100) return { protected: true, reason: 'RFC 5737 TEST-NET-2 documentation range' };
  if (a === 203 && b === 0 && c === 113) return { protected: true, reason: 'RFC 5737 TEST-NET-3 documentation range' };
  return { protected: false };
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

  async verifyRuleExists(): Promise<boolean> {
    return true;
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
    const safeName = ensureSentraRuleName('SentraBlock', ruleName, target, port);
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
    const verified = await this.verifyRuleExists(safeName);
    return {
      simulation: false,
      provider: this.apiName,
      applied: verified,
      ruleName: safeName,
      detail: verified
        ? `Applied and readback-verified Windows Defender Firewall block rule ${safeName}`
        : `Rule ${safeName} added but readback verification did not confirm it`,
    };
  }

  async allow(target: string, port: number, reason: string, ruleName?: string): Promise<FirewallExecutionResult> {
    await this.assertReadyAndAdmin();
    if (!isSafeFirewallTarget(target)) {
      throw new ServiceUnavailableException('Invalid firewall target format');
    }
    const safeName = ensureSentraRuleName('SentraAllow', ruleName, target, port);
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
    const verified = await this.verifyRuleExists(safeName);
    return {
      simulation: false,
      provider: this.apiName,
      applied: verified,
      ruleName: safeName,
      detail: verified
        ? `Applied and readback-verified Windows Defender Firewall allow rule ${safeName}`
        : `Rule ${safeName} added but readback verification did not confirm it`,
    };
  }

  async unblock(target: string, port: number, reason: string, ruleName?: string): Promise<FirewallExecutionResult> {
    await this.assertReadyAndAdmin();
    if (!isSafeFirewallTarget(target)) {
      throw new ServiceUnavailableException('Invalid firewall target format');
    }
    const safeName = ensureSentraRuleName('SentraBlock', ruleName, target, port);
    if (!isSentraOwnedRuleName(safeName)) {
      throw new ForbiddenException(`Refusing to delete non-Sentra firewall rule: ${safeName}`);
    }
    await execFileAsync('netsh', ['advfirewall', 'firewall', 'delete', 'rule', `name=${safeName}`]);
    const stillExists = await this.verifyRuleExists(safeName);
    return {
      simulation: false,
      provider: this.apiName,
      applied: !stillExists,
      ruleName: safeName,
      detail: !stillExists
        ? `Removed and verified deletion of Windows Defender Firewall rule ${safeName} (${reason})`
        : `Delete issued for ${safeName} but rule still appears in Windows Defender Firewall`,
    };
  }

  async verifyRuleExists(ruleName: string): Promise<boolean> {
    if (!this.authorized) return false;
    try {
      const { stdout } = await execFileAsync('netsh', ['advfirewall', 'firewall', 'show', 'rule', `name=${ruleName}`], {
        timeout: 4000,
      });
      return stdout.includes(ruleName);
    } catch {
      return false;
    }
  }
}
