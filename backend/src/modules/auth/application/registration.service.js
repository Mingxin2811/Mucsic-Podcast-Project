import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';

const second = 1000;
const minute = 60 * second;
const hour = 60 * minute;
const sendLimit = 5;

export class RegistrationError extends Error {
  constructor(code, message, details, retryAfter) {
    super(message);
    this.code = code;
    this.details = details;
    this.retryAfter = retryAfter;
  }
}

function invalidCredentials() {
  return new RegistrationError('VALIDATION_ERROR', 'Thông tin xác minh không hợp lệ.');
}

function isPending(user) {
  return user && !user.emailVerifiedAt && !user.deletedAt;
}

function enforceSendLimit(history, now) {
  const latest = history[0];
  if (!latest) return;

  const cooldownEnds = latest.createdAt.getTime() + minute;
  const oldestOfFive = history[sendLimit - 1];
  const limitEnds = oldestOfFive ? oldestOfFive.createdAt.getTime() + hour : 0;
  const wait = Math.max(cooldownEnds, limitEnds) - now.getTime();
  if (wait > 0) {
    throw new RegistrationError('RATE_LIMITED', 'Vui lòng chờ trước khi yêu cầu mã mới.',
      undefined, Math.ceil(wait / second));
  }
}

function otpDigest(secret, id, otp) {
  return createHmac('sha256', secret).update(`${id}:${otp}`).digest();
}

export function createRegistrationService({
  users, challenges, withTransaction, databaseNow, hashPassword, verifyPassword, secret, sendVerification,
}) {
  async function reserveChallenge(client, userId, now, history) {
    enforceSendLimit(history, now);
    const id = randomUUID();
    const unexpired = history.filter((challenge) => challenge.expiresAt > now);
    let otp;
    do {
      otp = String(randomInt(1_000_000)).padStart(6, '0');
    } while (unexpired.some((challenge) =>
      timingSafeEqual(challenge.codeDigest, otpDigest(secret, challenge.id, otp))));

    await challenges.invalidateOpenRegistrationChallenge(client, userId, now);
    await challenges.insertRegistrationChallenge(client, {
      id, userId, digest: otpDigest(secret, id, otp), createdAt: now,
      expiresAt: new Date(now.getTime() + 5 * minute),
    });
    return { id, userId, otp };
  }

  function requireConfiguration(requiresSender) {
    if (!secret || (requiresSender && !sendVerification)) {
      throw new RegistrationError('SERVICE_UNAVAILABLE', 'Dịch vụ tạm thời không khả dụng.');
    }
  }

  async function deliver(email, { id, userId, otp }) {
    const status = await sendVerification(email, otp);
    await withTransaction(async (client) => {
      await users.lockById(client, userId);
      await challenges.recordDelivery(client, id, status);
    });
    if (status === 'failed') {
      throw new RegistrationError('SERVICE_UNAVAILABLE', 'Dịch vụ tạm thời không khả dụng.');
    }
  }

  async function checkPassword(email, password) {
    const user = await users.findByEmail(email);
    if (!isPending(user) || !await verifyPassword(password, user.passwordHash)) {
      throw invalidCredentials();
    }
    return user;
  }

  async function lockPendingUser(client, email, snapshot) {
    const user = await users.lockByEmail(client, email);
    if (!isPending(user) || user.id !== snapshot.id || user.passwordHash !== snapshot.passwordHash) {
      throw invalidCredentials();
    }
    return user;
  }

  return {
    async register({ username, email, password }) {
      requireConfiguration(true);
      const hash = await hashPassword(password);
      const { challenge, outcome } = await withTransaction(async (client) => {
        const inserted = await users.insertPending(client, { username, email, hash });
        if (inserted) {
          const now = await databaseNow(client);
          const challenge = await reserveChallenge(client, inserted.id, now, []);
          return { challenge, outcome: 'created' };
        }

        const user = await users.lockByEmail(client, email);
        const conflictMessage = 'Email đã được đăng ký.';
        if (!isPending(user)) throw new RegistrationError('CONFLICT', conflictMessage);

        const now = await databaseNow(client);
        const history = await challenges.findRecentRegistrationChallenges(client, user.id, sendLimit);
        const lastIssued = history[0]?.createdAt ?? user.createdAt;
        if (now - lastIssued < 24 * hour) {
          throw new RegistrationError('CONFLICT', conflictMessage, { nextAction: 'resendVerification' });
        }

        await users.updateRegistration(client, user.id, username, hash);
        const challenge = await reserveChallenge(client, user.id, now, history);
        return { challenge, outcome: 'accepted' };
      });
      await deliver(email, challenge);
      return outcome;
    },

    async resend({ email, password }) {
      requireConfiguration(true);
      const snapshot = await checkPassword(email, password);
      const challenge = await withTransaction(async (client) => {
        const user = await lockPendingUser(client, email, snapshot);
        const now = await databaseNow(client);
        const history = await challenges.findRecentRegistrationChallenges(client, user.id, sendLimit);
        return reserveChallenge(client, user.id, now, history);
      });
      await deliver(email, challenge);
      return 'accepted';
    },

    async verify({ email, password, otp }) {
      requireConfiguration(false);
      const snapshot = await checkPassword(email, password);
      const verified = await withTransaction(async (client) => {
        const user = await lockPendingUser(client, email, snapshot);
        const challenge = await challenges.lockOpenRegistrationChallenge(client, user.id);
        const now = await databaseNow(client);
        if (!challenge || challenge.expiresAt <= now || challenge.failedAttempts >= 3 ||
            challenge.deliveryStatus === 'failed') return false;

        if (challenge.deliveryStatus === 'reserved') {
          const wait = challenge.createdAt.getTime() + 15 * second - now.getTime();
          if (wait > 0) {
            throw new RegistrationError('CONFLICT', 'Mã đang được gửi. Vui lòng thử lại.',
              { retryAfterSeconds: Math.ceil(wait / second) });
          }
          await challenges.markDeliveryUnknown(client, challenge.id);
        }

        if (!timingSafeEqual(challenge.codeDigest, otpDigest(secret, challenge.id, otp))) {
          await challenges.recordIncorrectAttempt(client, challenge.id, now);
          return false;
        }

        await challenges.markConsumed(client, challenge.id, now);
        await users.markEmailVerified(client, user.id, now);
        return true;
      });
      if (!verified) throw invalidCredentials();
      return 'verified';
    },
  };
}
