import { z } from 'zod';

const postgresUrl = z.url({ protocol: /^postgres(?:ql)?$/ });

const serverEnvironment = z.object({
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_ORIGIN: z.url({ protocol: /^https?$/ }).refine(
    (value) => URL.canParse(value) && new URL(value).origin === value,
    'Expected an HTTP(S) origin without a path, query, or fragment',
  ),
  DATABASE_URL: postgresUrl,
  OTP_HMAC_SECRET_BASE64URL: z.string().trim().optional(),
  GMAIL_SMTP_USER: z.string().trim().optional(),
  GMAIL_SMTP_APP_PASSWORD: z.string().optional(),
});

export function readServerConfig(env = process.env) {
  const config = serverEnvironment.parse(env);
  const encodedSecret = config.OTP_HMAC_SECRET_BASE64URL;
  const otpSecret = Buffer.from(encodedSecret ?? '', 'base64url');
  return {
    host: config.HOST,
    port: config.PORT,
    appOrigin: config.APP_ORIGIN,
    databaseUrl: config.DATABASE_URL,
    otpHmacSecret: otpSecret.length === 32 && otpSecret.toString('base64url') === encodedSecret
      ? otpSecret
      : undefined,
    gmailSmtpUser: config.GMAIL_SMTP_USER,
    gmailSmtpAppPassword: config.GMAIL_SMTP_APP_PASSWORD?.replace(/\s/g, ''),
  };
}

export function readDatabaseUrl(variable, env = process.env) {
  return z.object({ [variable]: postgresUrl }).parse(env)[variable];
}

export function readTestDatabaseUrl(env = process.env) {
  const testDatabaseUrl = readDatabaseUrl('TEST_DATABASE_URL', env);
  const target = (connectionString) => {
    const { hostname, port, pathname } = new URL(connectionString);
    return `${hostname.toLowerCase()}:${port || '5432'}${decodeURIComponent(pathname)}`;
  };

  if (env.DATABASE_URL && target(testDatabaseUrl) === target(env.DATABASE_URL)) {
    throw new Error('TEST_DATABASE_URL must target a database separate from DATABASE_URL.');
  }
  return testDatabaseUrl;
}
