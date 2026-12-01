import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const scryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const hashPrefix = 'scrypt$v1$N=32768,r=8,p=3';

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const digest = await derive(password, salt, 32, scryptOptions);
  return `${hashPrefix}$${salt.toString('base64url')}$${digest.toString('base64url')}`;
}

export async function verifyPassword(password, hash) {
  if (!hash.startsWith(`${hashPrefix}$`)) return false;
  const [encodedSalt, encodedDigest, extra] = hash.slice(hashPrefix.length + 1).split('$');
  if (!encodedSalt || !encodedDigest || extra !== undefined) return false;

  const salt = Buffer.from(encodedSalt, 'base64url');
  const digest = Buffer.from(encodedDigest, 'base64url');
  if (salt.length !== 16 || salt.toString('base64url') !== encodedSalt ||
      digest.length !== 32 || digest.toString('base64url') !== encodedDigest) return false;

  return timingSafeEqual(digest, await derive(password, salt, digest.length, scryptOptions));
}
