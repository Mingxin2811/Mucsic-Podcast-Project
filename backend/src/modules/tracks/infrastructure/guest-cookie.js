import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export const GUEST_COOKIE_NAME = 'soundwave_guest';
export const GUEST_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const GUEST_SIGNATURE_PREFIX = 'soundwave_guest:v1:';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function computeGuestDigest(guestId, secret) {
  return createHmac('sha256', secret)
    .update(`${GUEST_SIGNATURE_PREFIX}${guestId}`)
    .digest();
}

export function readGuestCookie(request) {
  const header = request.get('Cookie');
  if (!header) return undefined;
  let found;
  for (const segment of header.split(';')) {
    const separator = segment.indexOf('=');
    if (separator < 0) continue;
    const name = segment.slice(0, separator).trim();
    if (name !== GUEST_COOKIE_NAME) continue;
    if (found !== undefined) return undefined;
    found = segment.slice(separator + 1).trim();
  }
  return found || undefined;
}

export function signGuestId(guestId, secret) {
  const signature = computeGuestDigest(guestId, secret).toString('base64url');
  return `${guestId}.${signature}`;
}

export function verifyGuestCookie(rawValue, secret) {
  if (typeof rawValue !== 'string' || !secret) return undefined;
  const parts = rawValue.split('.');
  if (parts.length !== 2) return undefined;
  const [guestId, providedSignature] = parts;
  if (!UUID_PATTERN.test(guestId) || !providedSignature) return undefined;

  const decoded = Buffer.from(providedSignature, 'base64url');
  if (decoded.length !== 32 || decoded.toString('base64url') !== providedSignature) {
    return undefined;
  }

  const expected = computeGuestDigest(guestId, secret);
  if (!timingSafeEqual(decoded, expected)) return undefined;
  return guestId;
}

export function resolveGuestIdentity(request, secret) {
  const raw = readGuestCookie(request);
  const existingGuestId = verifyGuestCookie(raw, secret);
  if (existingGuestId) {
    return { guestId: existingGuestId, issuedCookieValue: null };
  }
  const guestId = randomUUID();
  return {
    guestId,
    issuedCookieValue: signGuestId(guestId, secret),
  };
}

export function guestCookieOptions(secureCookie) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: '/api',
    maxAge: GUEST_COOKIE_MAX_AGE_MS,
    secure: secureCookie,
  };
}
