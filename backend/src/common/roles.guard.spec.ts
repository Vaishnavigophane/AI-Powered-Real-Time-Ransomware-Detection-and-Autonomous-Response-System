import { Reflector } from '@nestjs/core';
import { Role } from './enums';
import { RolesGuard } from './roles.guard';

function context(role?: Role) {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({ user: role ? { role } : undefined }) }),
  } as never;
}

describe('RolesGuard', () => {
  it('allows a listed role and denies an unlisted role', () => {
    const reflector = {
      getAllAndOverride: jest.fn((key: string) => key === 'isPublic' ? false : [Role.Admin, Role.SecurityAnalyst]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(context(Role.SecurityAnalyst))).toBe(true);
    expect(guard.canActivate(context(Role.Viewer))).toBe(false);
  });
});
