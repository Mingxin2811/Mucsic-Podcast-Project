import express from 'express';
import {
  createPasswordController, createRegistrationController, createSessionController, handleAuthError,
} from './auth.controller.js';
import { requireJsonContentType } from './auth.middleware.js';

export function createAuthRouter({ registrationService, sessionService, passwordService, guards, appOrigin }) {
  const router = express.Router();
  const secureCookie = Boolean(appOrigin?.startsWith('https://'));
  const registration = createRegistrationController(registrationService);
  const session = createSessionController(sessionService, { secureCookie });
  const password = createPasswordController(passwordService, { secureCookie });
  const parseJson = express.json({ limit: '128kb' });

  router.post('/register', guards.requireOrigin, requireJsonContentType, parseJson, registration.register);
  router.post('/verify-email', guards.requireOrigin, requireJsonContentType, parseJson, registration.verify);
  router.post('/resend-verification', guards.requireOrigin, requireJsonContentType, parseJson, registration.resend);

  router.post('/login', guards.requireOrigin, requireJsonContentType, parseJson, session.login);
  router.post('/logout', guards.requireOrigin, guards.requireAuth, guards.requireCsrf, session.logout);
  router.get('/me', guards.requireAuth, session.me);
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
