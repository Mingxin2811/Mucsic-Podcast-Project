import { createPasswordService } from './application/password.service.js';
import { scheduleRegistrationOtpCleanup } from './application/registration-otp-cleanup.js';
import { createRegistrationService } from './application/registration.service.js';
import { createSessionService } from './application/session.service.js';
import { createSessionGuards, requireOrigin } from './http/auth.middleware.js';
import { createAuthRouter } from './http/auth.routes.js';
import { createOtpMailSender } from './infrastructure/gmail-smtp.js';
import { signSessionToken, verifySessionToken } from './infrastructure/jwt.js';
import * as challenges from './infrastructure/otp.repository.js';
import { hashPassword, verifyPassword } from './infrastructure/password.js';
import { databaseNow, withTransaction } from './infrastructure/postgres.js';
import { createSessionsRepository } from './infrastructure/sessions.repository.js';
import { createUsersRepository } from './infrastructure/users.repository.js';

export function createAuthModule({ prisma, config, createMailTransport, getCreatorProfile }) {
  const users = createUsersRepository(prisma);
  const sessions = createSessionsRepository(prisma);
  const runInTransaction = (run) => withTransaction(prisma, run);
  const mailSender = createOtpMailSender(config, createMailTransport);

  const registrationService = createRegistrationService({
    users,
    challenges,
    withTransaction: runInTransaction,
    databaseNow,
    hashPassword,
    verifyPassword,
    secret: config.otpHmacSecret,
    sendVerification: mailSender?.sendVerification,
  });

  const sessionService = createSessionService({
    users,
    sessions,
    getCreatorProfile,
    withTransaction: runInTransaction,
    databaseNow,
    verifyPassword,
    signSessionToken,
    verifySessionToken,
    jwt: {
      secret: config.jwtSecret,
      issuer: config.jwtIssuer ?? 'soundwave-api',
      audience: config.jwtAudience ?? 'soundwave-web',
    },
  });

  const passwordService = createPasswordService({
    users,
    sessions,
    challenges,
    withTransaction: runInTransaction,
    databaseNow,
    hashPassword,
    verifyPassword,
    secret: config.otpHmacSecret,
    sendPasswordReset: mailSender?.sendPasswordReset,
  });

  const guards = {
    requireOrigin: requireOrigin(config.appOrigin),
    ...createSessionGuards(sessionService),
  };

  return {
    router: createAuthRouter({
      registrationService,
      sessionService,
      passwordService,
      guards,
      appOrigin: config.appOrigin,
    }),
    guards,
    startOtpCleanup() {
      return scheduleRegistrationOtpCleanup(() => challenges.deleteOldChallenges(prisma));
    },
    drainDeliveries() {
      return passwordService.drainDeliveries();
    },
  };
}
