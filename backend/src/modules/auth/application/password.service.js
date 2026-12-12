import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const second = 1000;
const minute = 60 * second;
const hour = 60 * minute;
const sendLimit = 5;
const FORGOT_PASSWORD_MESSAGE = 'Nếu tài khoản đủ điều kiện, bạn sẽ nhận được mã khôi phục.';

export class PasswordError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function unauthenticated() {
  return new PasswordError('UNAUTHENTICATED', 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
}

function serviceUnavailable() {
  return new PasswordError('SERVICE_UNAVAILABLE', 'Dịch vụ tạm thời không khả dụng.');
}

function isActiveVerified(user) {
  return Boolean(user && user.emailVerifiedAt && !user.deletedAt);
}

function isRateLimited(history, now) {
  const latest = history[0];
  if (!latest) return false;

  const cooldownEnds = latest.createdAt.getTime() + minute;
  const oldestOfFive = history[sendLimit - 1];
  const limitEnds = oldestOfFive ? oldestOfFive.createdAt.getTime() + hour : 0;
  return Math.max(cooldownEnds, limitEnds) > now.getTime();
}

function otpDigest(secret, id, otp) {
  return createHmac('sha256', secret).update(`${id}:${otp}`).digest();
}

export function createPasswordService({
  users, sessions, challenges, withTransaction, databaseNow, hashPassword, verifyPassword,
  secret, sendPasswordReset, minForgotResponseMs = 30,
}) {
  const pendingDeliveries = new Set();

  function requireConfiguration(requiresSender) {
    if (!secret || (requiresSender && !sendPasswordReset)) {
      throw serviceUnavailable();
    }
  }

  function trackDelivery(promise) {
    pendingDeliveries.add(promise);
    promise.finally(() => { pendingDeliveries.delete(promise); });
  }

  async function deliverReset(email, { id, userId, otp }) {
    try {
      const status = await sendPasswordReset(email, otp);
      await withTransaction(async (tx) => {
        await users.lockById(tx, userId);
        await challenges.recordDelivery(tx, id, status);
      });
    } catch {
      console.error('Could not complete password reset OTP delivery.');
    }
  }

  return {
    async forgotPassword({ email }) {
      requireConfiguration(true);
      const startedAt = performance.now();

      const challenge = await withTransaction(async (tx) => {
        const user = await users.lockByEmail(tx, email);
        if (!isActiveVerified(user)) return undefined;

        const now = await databaseNow(tx);
        const history = await challenges.findRecentChallenges(tx, user.id, 'reset_password', sendLimit);
        if (isRateLimited(history, now)) return undefined;

        const id = randomUUID();
        const unexpired = history.filter((item) => item.expiresAt > now);
        let otp;
        do {
          otp = String(randomInt(1_000_000)).padStart(6, '0');
        } while (unexpired.some((item) =>
          timingSafeEqual(item.codeDigest, otpDigest(secret, item.id, otp))));

        await challenges.invalidateOpenChallenge(tx, user.id, 'reset_password', now);
        await challenges.insertChallenge(tx, {
          id,
          userId: user.id,
          purpose: 'reset_password',
          digest: otpDigest(secret, id, otp),
          createdAt: now,
          expiresAt: new Date(now.getTime() + 5 * minute),
        });
        return { id, userId: user.id, otp };
      });

      if (challenge) {
        trackDelivery(deliverReset(email, challenge));
      }

      const remaining = minForgotResponseMs - (performance.now() - startedAt);
      if (remaining > 0) await delay(remaining);
      return { message: FORGOT_PASSWORD_MESSAGE };
    },

    async resetPassword({ email, otp, newPassword }) {
      requireConfiguration(false);
      const hash = await hashPassword(newPassword);

      const updated = await withTransaction(async (tx) => {
        const user = await users.lockByEmail(tx, email);
        if (!isActiveVerified(user)) return false;

        const challenge = await challenges.lockOpenChallenge(tx, user.id, 'reset_password');
        const now = await databaseNow(tx);
        if (!challenge || challenge.expiresAt <= now || challenge.failedAttempts >= 3 ||
            challenge.deliveryStatus === 'failed') {
          return false;
        }

        if (challenge.deliveryStatus === 'reserved') {
          const wait = challenge.createdAt.getTime() + 15 * second - now.getTime();
          if (wait > 0) return false;
          await challenges.markDeliveryUnknown(tx, challenge.id);
        }

        if (!timingSafeEqual(challenge.codeDigest, otpDigest(secret, challenge.id, otp))) {
          await challenges.recordIncorrectAttempt(tx, challenge.id, now);
          return false;
        }

        await challenges.markConsumed(tx, challenge.id, now);
        await users.updatePasswordHash(tx, user.id, hash);
        await sessions.revokeAllForUser(tx, user.id, now);
        return true;
      });

      if (!updated) {
        throw new PasswordError('VALIDATION_ERROR', 'Thông tin đặt lại mật khẩu không hợp lệ.');
      }
    },

    async changePassword({ userId, sessionId, currentPassword, newPassword }) {
      const snapshot = await users.findById(userId);
      if (!isActiveVerified(snapshot)) throw unauthenticated();

      const currentLength = Array.from(currentPassword).length;
      if (currentLength < 12 || currentLength > 128 ||
          !await verifyPassword(currentPassword, snapshot.passwordHash)) {
        throw new PasswordError('VALIDATION_ERROR', 'Mật khẩu hiện tại không chính xác.');
      }

      const hash = await hashPassword(newPassword);
      await withTransaction(async (tx) => {
        const locked = await users.lockAccountById(tx, userId);
        if (!isActiveVerified(locked) || !await sessions.isActive(tx, sessionId, userId)) {
          throw unauthenticated();
        }
        if (locked.passwordHash !== snapshot.passwordHash) {
          throw new PasswordError('VALIDATION_ERROR', 'Mật khẩu hiện tại không chính xác.');
        }

        const now = await databaseNow(tx);
        await users.updatePasswordHash(tx, userId, hash);
        await sessions.revokeAllForUser(tx, userId, now);
      });
    },

    async drainDeliveries() {
      while (pendingDeliveries.size > 0) {
        await Promise.allSettled([...pendingDeliveries]);
      }
    },
  };
}
