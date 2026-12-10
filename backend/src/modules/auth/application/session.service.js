import { randomBytes, randomUUID } from 'node:crypto';

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_AVATAR_URL = '/uploads/images/default-avatar.png';

export class SessionError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function invalidLogin() {
  return new SessionError('UNAUTHENTICATED', 'Email hoặc mật khẩu không hợp lệ.');
}

function unauthenticated() {
  return new SessionError('UNAUTHENTICATED', 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
}

function serviceUnavailable() {
  return new SessionError('SERVICE_UNAVAILABLE', 'Dịch vụ tạm thời không khả dụng.');
}

function isActiveVerified(user) {
  return Boolean(user && user.emailVerifiedAt && !user.deletedAt);
}

function formatAuthUser(user, creatorProfile) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    creatorStatus: creatorProfile.creatorStatus,
    channelName: creatorProfile.channelName,
    bio: creatorProfile.bio,
    avatarUrl: user.avatarUrl ?? DEFAULT_AVATAR_URL,
    createdAt: user.createdAt.toISOString(),
  };
}

export function createSessionService({
  users, sessions, getCreatorProfile, withTransaction, databaseNow, verifyPassword, signSessionToken,
  verifySessionToken, jwt,
}) {
  function requireJwtConfiguration() {
    if (!jwt?.secret) throw serviceUnavailable();
  }

  return {
    async login({ email, password }) {
      requireJwtConfiguration();
      const passwordLength = Array.from(password).length;
      const snapshot = await users.findByEmail(email);
      if (!isActiveVerified(snapshot) || passwordLength < 12 || passwordLength > 128 ||
          !await verifyPassword(password, snapshot.passwordHash)) {
        throw invalidLogin();
      }

      const { user, session } = await withTransaction(async (tx) => {
        const locked = await users.lockAccountById(tx, snapshot.id);
        if (!isActiveVerified(locked) || locked.passwordHash !== snapshot.passwordHash) {
          throw invalidLogin();
        }
        const now = await databaseNow(tx);
        const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
        const id = randomUUID();
        const csrfToken = randomBytes(32);
        await sessions.insert(tx, { id, userId: locked.id, csrfToken, createdAt: now, expiresAt });
        return { user: locked, session: { id, createdAt: now, expiresAt } };
      });

      const creatorProfile = await getCreatorProfile(user.id);
      const token = await signSessionToken({
        secret: jwt.secret,
        issuer: jwt.issuer,
        audience: jwt.audience,
        userId: user.id,
        sessionId: session.id,
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
      });

      return { token, expiresAt: session.expiresAt, user: formatAuthUser(user, creatorProfile) };
    },

    async authenticate(token) {
      requireJwtConfiguration();
      if (!token) throw unauthenticated();
      const claims = await verifySessionToken({
        token,
        secret: jwt.secret,
        issuer: jwt.issuer,
        audience: jwt.audience,
      });
      if (!claims) throw unauthenticated();
      const active = await sessions.findActiveWithUser(claims.sessionId, claims.userId);
      if (!active) throw unauthenticated();
      return active;
    },

    async getCurrentUser(user) {
      const creatorProfile = await getCreatorProfile(user.id);
      return formatAuthUser(user, creatorProfile);
    },

    async logout(sessionId) {
      const revoked = await sessions.revokeById(sessionId);
      if (!revoked) throw unauthenticated();
    },
  };
}
