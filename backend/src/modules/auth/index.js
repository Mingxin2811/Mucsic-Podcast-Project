import { scheduleRegistrationOtpCleanup } from './application/registration-otp-cleanup.js';
import { createRegistrationService } from './application/registration.service.js';
import { createRegistrationRouter } from './http/auth.routes.js';
import { createVerificationSender } from './infrastructure/gmail-smtp.js';
import * as challenges from './infrastructure/otp.repository.js';
import { hashPassword, verifyPassword } from './infrastructure/password.js';
import { databaseNow, withTransaction } from './infrastructure/postgres.js';
import { createUsersRepository } from './infrastructure/users.repository.js';

export function createAuthModule({ prisma, config, createMailTransport }) {
  const service = createRegistrationService({
    users: createUsersRepository(prisma),
    challenges,
    withTransaction: (run) => withTransaction(prisma, run),
    databaseNow,
    hashPassword,
    verifyPassword,
    secret: config.otpHmacSecret,
    sendVerification: createVerificationSender(config, createMailTransport),
  });

  return {
    router: createRegistrationRouter(service, config.appOrigin),
    startOtpCleanup() {
      return scheduleRegistrationOtpCleanup(() => challenges.deleteOldRegistrationChallenges(prisma));
    },
  };
}
