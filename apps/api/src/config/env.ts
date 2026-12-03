import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),
  WEB_ORIGIN: z.string().default('http://localhost:5173'),
  CORS_ORIGIN: z.string().optional(),
  FRONTEND_URL: z.string().optional(),
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_DIR: z.string().default('./uploads'),
  EMAIL_PROVIDER: z.string().default('dev-console'),
  PUSH_PROVIDER: z.string().default('unconfigured'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export function getAllowedOrigins(): string[] {
  const raw = [env.CORS_ORIGIN, env.WEB_ORIGIN, env.FRONTEND_URL]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(',');

  const origins = Array.from(
    new Set(
      raw
        .split(',')
        .map((o) => o.trim().replace(/\/$/, ''))
        .filter(Boolean),
    ),
  );

  if (env.NODE_ENV === 'production' && origins.includes('*')) {
    throw new Error('Wildcard CORS (*) is not allowed in production');
  }

  return origins;
}
