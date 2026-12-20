import express from 'express';
import { requireJsonOrMultipartContentType } from '../../../shared/multipart.js';
import {
  createAdminUsersController, createAvatarController, createPasswordController,
  createRegistrationController, createSessionController, handleAuthError,
} from './auth.controller.js';
import { requireJsonContentType } from './auth.middleware.js';

export function createAuthRouter({
  registrationService, sessionService, passwordService, avatarService,
  mediaStorage, imageProcessor, guards, appOrigin,
}) {
  const router = express.Router();
  const secureCookie = Boolean(appOrigin?.startsWith('https://'));
  const registration = createRegistrationController(registrationService);
  const session = createSessionController(sessionService, { secureCookie });
  const password = createPasswordController(passwordService, { secureCookie });
  const avatar = createAvatarController({
    service: avatarService,
    storage: mediaStorage,
    imageProcessor,
  });
  const parseJson = express.json({ limit: '128kb' });

  router.post('/register', guards.requireOrigin, requireJsonContentType, parseJson, registration.register);
  router.post('/verify-email', guards.requireOrigin, requireJsonContentType, parseJson, registration.verify);
  router.post('/resend-verification', guards.requireOrigin, requireJsonContentType, parseJson, registration.resend);

  router.post('/login', guards.requireOrigin, requireJsonContentType, parseJson, session.login);
  router.post('/logout', guards.requireOrigin, guards.requireAuth, guards.requireCsrf, session.logout);
  router.get('/me', guards.requireAuth, session.me);
  router.patch(
    '/me/avatar',
    guards.requireOrigin,
    requireJsonOrMultipartContentType,
    guards.requireAuth,
    guards.requireCsrf,
    avatar.updateAvatar,
  );
  router.get('/csrf', guards.requireAuth, session.csrf);

  router.post('/forgot-password', guards.requireOrigin, requireJsonContentType, parseJson, password.forgotPassword);
  router.post('/reset-password', guards.requireOrigin, requireJsonContentType, parseJson, password.resetPassword);
  router.post(
    '/change-password',
    guards.requireOrigin,
    requireJsonContentType,
    guards.requireAuth,
    guards.requireCsrf,
    parseJson,
    password.changePassword,
  );

  router.use(handleAuthError);
  return router;
}

export function createAdminUsersRouter({ adminUsersService, guards }) {
  const router = express.Router();
  const adminUsers = createAdminUsersController(adminUsersService);
  const parseJson = express.json({ limit: '128kb' });

  router.get(
    '/admin/users',
    guards.requireAuth,
    guards.requireRole('admin'),
    adminUsers.listUsers,
  );
  router.patch(
    '/admin/users/:id/status',
    guards.requireOrigin,
    requireJsonContentType,
    guards.requireAuth,
    guards.requireCsrf,
    guards.requireRole('admin'),
    parseJson,
    adminUsers.updateUserStatus,
  );

  router.use(handleAuthError);
  return router;
}
