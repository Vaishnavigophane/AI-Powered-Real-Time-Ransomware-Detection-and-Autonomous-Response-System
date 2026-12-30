import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { Role } from '../common/enums';

describe('AuthService session lifecycle', () => {
  const user = {
    _id: 'user-1',
    username: 'analyst',
    email: 'analyst@example.test',
    displayName: 'Test Analyst',
    role: Role.SecurityAnalyst,
    tokenVersion: 3,
  };

  it('atomically rotates refresh tokens and disconnects old sockets', async () => {
    const users = { findOneAndUpdate: jest.fn(async () => ({ ...user, tokenVersion: 4 })) };
    const jwt = {
      verifyAsync: jest.fn(async () => ({ sub: user._id, tokenVersion: 3, tokenUse: 'refresh' })),
      sign: jest.fn(() => 'signed-token'),
    };
    const gateway = { disconnectUser: jest.fn() };
    const service = new AuthService(users as never, jwt as never, gateway as never);

    const result = await service.refresh('old-refresh-token');

    expect(users.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: user._id, tokenVersion: 3 }, { $inc: { tokenVersion: 1 } }, { new: true },
    );
    expect(result.user.role).toBe(Role.SecurityAnalyst);
    expect(result.accessToken).toBe('signed-token');
    expect(gateway.disconnectUser).toHaveBeenCalledWith(user._id);
  });

  it('rejects stale refresh tokens without issuing a new session', async () => {
    const users = { findOneAndUpdate: jest.fn(async () => null) };
    const jwt = {
      verifyAsync: jest.fn(async () => ({ sub: user._id, tokenVersion: 2, tokenUse: 'refresh' })),
      sign: jest.fn(),
    };
    const gateway = { disconnectUser: jest.fn() };
    const service = new AuthService(users as never, jwt as never, gateway as never);

    await expect(service.refresh('replayed-token')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(jwt.sign).not.toHaveBeenCalled();
    expect(gateway.disconnectUser).not.toHaveBeenCalled();
  });

  it('revokes tokens and sockets on logout', async () => {
    const users = { updateOne: jest.fn(async () => ({ modifiedCount: 1 })) };
    const gateway = { disconnectUser: jest.fn() };
    const service = new AuthService(users as never, {} as never, gateway as never);

    await expect(service.logout(user._id)).resolves.toEqual({ success: true });
    expect(users.updateOne).toHaveBeenCalledWith({ _id: user._id }, { $inc: { tokenVersion: 1 } });
    expect(gateway.disconnectUser).toHaveBeenCalledWith(user._id);
  });
});
