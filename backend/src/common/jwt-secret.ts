import { ConfigService } from '@nestjs/config';

export function jwtSecret(config: ConfigService): string {
  const configured = config.get<string>('JWT_SECRET');
  if (config.get<string>('NODE_ENV') === 'production') {
    if (!configured || configured.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters in production');
    return configured;
  }
  return configured ?? 'dev-only-change-me';
}
