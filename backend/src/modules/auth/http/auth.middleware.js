import { timingSafeEqual } from 'node:crypto';
import { SessionError } from '../application/session.service.js';

export const SESSION_COOKIE_NAME = 'soundwave_session';
const UNAUTHORIZED_CHALLENGE = 'SoundwaveSession realm="Soundwave"';

export function writeError(response, status, code, message, details) {
  response.status(status).json({ success: false, error: { code, message, details } });
}

export function writeUnauthorized(response, message) {
  response.set('WWW-Authenticate', UNAUTHORIZED_CHALLENGE);
  response.set('Cache-Control', 'no-store');
  return writeError(response, 401, 'UNAUTHENTICATED', message);
}

export function requireOrigin(appOrigin) {
  return (request, response, next) => {
    const origin = request.get('Origin');
    if (!origin || !appOrigin || origin !== appOrigin) {
      return writeError(response, 403, 'FORBIDDEN', 'Origin không hợp lệ.');
    }
    next();
  };
}

export function requireJsonContentType(request, response, next) {
  const mediaType = request.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    return writeError(response, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Yêu cầu phải dùng application/json.');
  }
  next();
}

export function requireRole(...allowedRoles) {
  const allowed = new Set(allowedRoles);
  return (request, response, next) => {
    if (!request.auth?.user || !allowed.has(request.auth.user.role)) {
      return writeError(response, 403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.');
    }
    next();
  };
}

export function readSessionCookie(request) {
  const header = request.get('Cookie');
  if (!header) return undefined;
  let found;
  for (const segment of header.split(';')) {
    const separator = segment.indexOf('=');
    if (separator < 0) continue;
    const name = segment.slice(0, separator).trim();
    if (name !== SESSION_COOKIE_NAME) continue;
    if (found !== undefined) return undefined;
    found = segment.slice(separator + 1).trim();
  }
  return found || undefined;
}

export function createSessionGuards(sessionService) {
  function verifyCsrf(request, response, next) {
    const expected = request.auth?.session?.csrfToken;
    const provided = request.get('X-CSRF-Token');
    if (!expected || !provided) {
      return writeError(response, 403, 'FORBIDDEN', 'CSRF token không hợp lệ.');
    }
    const decoded = Buffer.from(provided, 'base64url');
    if (decoded.length !== expected.length ||
        decoded.toString('base64url') !== provided ||
        !timingSafeEqual(decoded, expected)) {
      return writeError(response, 403, 'FORBIDDEN', 'CSRF token không hợp lệ.');
    }
    next();
  }

  return {
    async requireAuth(request, response, next) {
      const token = readSessionCookie(request);
      try {
        request.auth = await sessionService.authenticate(token);
        next();
      } catch (error) {
        if (error instanceof SessionError) {
          if (error.code === 'UNAUTHENTICATED') return writeUnauthorized(response, error.message);
          return writeError(response, 503, 'SERVICE_UNAVAILABLE', error.message);
        }
        next(error);
      }
    },

    async optionalAuth(request, response, next) {
      const token = readSessionCookie(request);
      if (!token) {
        request.auth = null;
        next();
        return;
      }
      try {
        request.auth = await sessionService.authenticate(token);
        next();
      } catch (error) {
        if (error instanceof SessionError) {
          if (error.code === 'UNAUTHENTICATED') {
            request.auth = null;
            next();
            return;
          }
          return writeError(response, 503, 'SERVICE_UNAVAILABLE', error.message);
        }
        next(error);
      }
    },

    requireCsrf: verifyCsrf,

    requireCsrfIfAuthenticated(request, response, next) {
      if (!request.auth) {
        next();
        return;
      }
      return verifyCsrf(request, response, next);
    },
  };
}
