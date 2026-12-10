import { SignJWT, jwtVerify } from 'jose';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POSITIVE_INT_PATTERN = /^[1-9][0-9]*$/;
const INT4_MAX = 2_147_483_647;

export function signSessionToken({ secret, issuer, audience, userId, sessionId, createdAt, expiresAt }) {
  const iat = Math.floor(createdAt.getTime() / 1000);
  const exp = Math.floor(expiresAt.getTime() / 1000);
  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(userId))
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt(iat)
    .setExpirationTime(exp)
    .sign(secret);
}

export async function verifySessionToken({ token, secret, issuer, audience }) {
  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ['HS256'],
      issuer,
      audience,
    });
    if (typeof payload.sub !== 'string' || !POSITIVE_INT_PATTERN.test(payload.sub)) return undefined;
    const userId = Number(payload.sub);
    if (!Number.isSafeInteger(userId) || userId > INT4_MAX) return undefined;
    if (typeof payload.sid !== 'string' || !UUID_PATTERN.test(payload.sid)) return undefined;
    return { userId, sessionId: payload.sid };
  } catch {
    return undefined;
  }
}
