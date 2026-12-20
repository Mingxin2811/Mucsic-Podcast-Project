import { createImageProcessor } from '../../shared/media-processor.js';
import { createMediaStorage } from '../../shared/media-storage.js';
import { createAdminUsersService } from './application/admin-users.service.js';
import { createAvatarService } from './application/avatar.service.js';
import { createPasswordService } from './application/password.service.js';
import { scheduleRegistrationOtpCleanup } from './application/registration-otp-cleanup.js';
import { createRegistrationService } from './application/registration.service.js';
import { createSessionService } from './application/session.service.js';
import {
  createSessionGuards, requireJsonContentType, requireOrigin, requireRole,
} from './http/auth.middleware.js';
import { createAdminUsersRouter, createAuthRouter } from './http/auth.routes.js';
import { createOtpMailSender } from './infrastructure/gmail-smtp.js';
import { signSessionToken, verifySessionToken } from './infrastructure/jwt.js';
import * as challenges from './infrastructure/otp.repository.js';
import { hashPassword, verifyPassword } from './infrastructure/password.js';
import { databaseNow, withTransaction } from './infrastructure/postgres.js';
import { createSessionsRepository } from './infrastructure/sessions.repository.js';
import { createUsersRepository } from './infrastructure/users.repository.js';

export function createAuthModule({
  prisma,
  config,
  createMailTransport,
  getCreatorProfile,
  getCreatorProfiles,
  syncPlaylistVisibilityForCreator,
  mediaStorage,
  imageProcessor,
}) {
  const users = createUsersRepository(prisma);
  const sessions = createSessionsRepository(prisma);
  const storage = mediaStorage ?? createMediaStorage(config.mediaRoot);
  const processor = imageProcessor ?? createImageProcessor();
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
    requireJsonContentType,
    requireRole,
    ...createSessionGuards(sessionService),
  };

  const userAccess = {
    lockAccountById(tx, userId) {
      return users.lockAccountById(tx, userId);
    },
    async lockAccountsByIds(tx, userIds) {
      const sorted = [...new Set(userIds)].sort((a, b) => a - b);
      const locked = new Map();
      for (const userId of sorted) {
        const user = await users.lockAccountById(tx, userId);
        if (user) locked.set(user.id, user);
      }
      return locked;
    },
    updateRole(tx, userId, role) {
      return users.updateRole(tx, userId, role);
    },
  };

  const avatarService = createAvatarService({
    users,
    storage,
    imageProcessor: processor,
    getCreatorProfile,
    withTransaction: runInTransaction,
  });

  const adminUsersService = createAdminUsersService({
    users,
    sessions,
    lockAccountsByIds: userAccess.lockAccountsByIds,
    getCreatorProfiles,
    syncPlaylistVisibilityForCreator,
    withTransaction: runInTransaction,
    databaseNow,
  });

  return {
    router: createAuthRouter({
      registrationService,
      sessionService,
      passwordService,
      avatarService,
      mediaStorage: storage,
      imageProcessor: processor,
      guards,
      appOrigin: config.appOrigin,
    }),
    adminRouter: createAdminUsersRouter({
      adminUsersService,
      guards,
    }),
    guards,
    userAccess,
    startOtpCleanup() {
      return scheduleRegistrationOtpCleanup(() => challenges.deleteOldChallenges(prisma));
    },
    drainDeliveries() {
      return passwordService.drainDeliveries();
    },
  };
}
