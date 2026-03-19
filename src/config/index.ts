import dotenv from 'dotenv';
dotenv.config();

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function optionalEnv(key: string, defaultValue: string): string {
  return process.env[key] ?? defaultValue;
}

export const config = {
  ups: {
    clientId: requireEnv('UPS_CLIENT_ID'),
    clientSecret: requireEnv('UPS_CLIENT_SECRET'),
    accountNumber: requireEnv('UPS_ACCOUNT_NUMBER'),
    baseUrl: optionalEnv('UPS_BASE_URL', 'https://onlinetools.ups.com'),
    authUrl: optionalEnv(
      'UPS_AUTH_URL',
      'https://onlinetools.ups.com/security/v1/oauth/token'
    ),
  },
  http: {
    timeoutMs: parseInt(optionalEnv('HTTP_TIMEOUT_MS', '10000'), 10),
  },
  nodeEnv: optionalEnv('NODE_ENV', 'development'),
} as const;

export type Config = typeof config;
