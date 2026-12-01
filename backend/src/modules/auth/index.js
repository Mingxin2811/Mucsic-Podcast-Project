import { scheduleRegistrationOtpCleanup } from './application/registration-otp-cleanup.js';
import { createRegistrationService } from './application/registration.service.js';
import { createRegistrationRouter } from './http/auth.routes.js';
import * as challenges from './infrastructure/otp.repository.js';
import { hashPassword, verifyPassword } from './infrastructure/password.js';
import { databaseNow, withTransaction } from './infrastructure/postgres.js';
import { createVerificationSender } from './infrastructure/resend.js';
import { createUsersRepository } from './infrastructure/users.repository.js';

export function createAuthModule({ prisma, config, fetchEmail }) {
  const service = createRegistrationService({
    users: createUsersRepository(prisma),
    challenges,
    withTransaction: (run) => withTransaction(prisma, run),
    databaseNow,
    hashPassword,
    verifyPassword,
    secret: config.otpHmacSecret,
    sendVerification: createVerificationSender(config, fetchEmail),
  });

  return {
    router: createRegistrationRouter(service, config.appOrigin),
    startOtpCleanup() {
      return scheduleRegistrationOtpCleanup(() => challenges.deleteOldRegistrationChallenges(prisma));
    },
  };
}
