import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const BACKEND_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_MEDIA_ROOT = path.join(BACKEND_ROOT, 'uploads');
const postgresUrl = z.url({ protocol: /^postgres(?:ql)?$/ });

const serverEnvironment = z.object({
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_ORIGIN: z.url({ protocol: /^https?$/ }).refine(
    (value) => URL.canParse(value) && new URL(value).origin === value,
    'Expected an HTTP(S) origin without a path, query, or fragment',
  ),
  DATABASE_URL: postgresUrl,
  JWT_ISSUER: z.string().trim().min(1).default('soundwave-api'),
  JWT_AUDIENCE: z.string().trim().min(1).default('soundwave-web'),
  JWT_SECRET_BASE64URL: z.string().trim().optional(),
  OTP_HMAC_SECRET_BASE64URL: z.string().trim().optional(),
  GUEST_COOKIE_SECRET_BASE64URL: z.string().trim().optional(),
  GMAIL_SMTP_USER: z.string().trim().optional(),
  GMAIL_SMTP_APP_PASSWORD: z.string().optional(),
  MEDIA_ROOT: z.string().trim().min(1).optional(),
  FFMPEG_PATH: z.string().trim().min(1).optional(),
  FFPROBE_PATH: z.string().trim().min(1).optional(),
});

function decodeSecret32(encoded) {
  if (!encoded) return undefined;
  const secret = Buffer.from(encoded, 'base64url');
  return secret.length === 32 && secret.toString('base64url') === encoded ? secret : undefined;
}

export function readServerConfig(env = process.env) {
  const config = serverEnvironment.parse(env);
  return {
    host: config.HOST,
    port: config.PORT,
    appOrigin: config.APP_ORIGIN,
    databaseUrl: config.DATABASE_URL,
    jwtIssuer: config.JWT_ISSUER,
    jwtAudience: config.JWT_AUDIENCE,
    jwtSecret: decodeSecret32(config.JWT_SECRET_BASE64URL),
    otpHmacSecret: decodeSecret32(config.OTP_HMAC_SECRET_BASE64URL),
    guestCookieSecret: decodeSecret32(config.GUEST_COOKIE_SECRET_BASE64URL),
    gmailSmtpUser: config.GMAIL_SMTP_USER,
    gmailSmtpAppPassword: config.GMAIL_SMTP_APP_PASSWORD?.replace(/\s/g, ''),
    mediaRoot: config.MEDIA_ROOT ? path.resolve(config.MEDIA_ROOT) : DEFAULT_MEDIA_ROOT,
    ffmpegPath: config.FFMPEG_PATH || 'ffmpeg',
    ffprobePath: config.FFPROBE_PATH || 'ffprobe',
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
