import { UnauthorizedException } from '@nestjs/common';
import { AgentTokenGuard } from './agent-token.guard';

function context(token?: string) {
  return {
    switchToHttp: () => ({ getRequest: () => ({ header: () => token }) }),
  } as never;
}

describe('AgentTokenGuard', () => {
  it('accepts only the configured long token', () => {
    const token = 'local-agent-token-0123456789-abcdefghijklmnopqrstuvwxyz';
    const guard = new AgentTokenGuard({ get: () => token } as never);
    expect(guard.canActivate(context(token))).toBe(true);
  });

  it('rejects missing or mismatched tokens', () => {
    const token = 'local-agent-token-0123456789-abcdefghijklmnopqrstuvwxyz';
    const guard = new AgentTokenGuard({ get: () => token } as never);
    expect(() => guard.canActivate(context())).toThrow(UnauthorizedException);
    expect(() => guard.canActivate(context('wrong-token'))).toThrow(UnauthorizedException);
  });

  it('rejects weak configured secrets', () => {
    const guard = new AgentTokenGuard({ get: () => 'short' } as never);
    expect(() => guard.canActivate(context('short'))).toThrow(UnauthorizedException);
  });
});
