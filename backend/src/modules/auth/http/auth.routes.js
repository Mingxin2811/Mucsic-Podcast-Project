import express from 'express';
import { createRegistrationController, createSessionController, handleAuthError } from './auth.controller.js';
import { requireJsonContentType } from './auth.middleware.js';

export function createAuthRouter({ registrationService, sessionService, guards, appOrigin }) {
  const router = express.Router();
  const registration = createRegistrationController(registrationService);
  const session = createSessionController(sessionService, {
    secureCookie: Boolean(appOrigin?.startsWith('https://')),
  });
  const parseJson = express.json({ limit: '128kb' });

  router.post('/register', guards.requireOrigin, requireJsonContentType, parseJson, registration.register);
  router.post('/verify-email', guards.requireOrigin, requireJsonContentType, parseJson, registration.verify);
  router.post('/resend-verification', guards.requireOrigin, requireJsonContentType, parseJson, registration.resend);

  router.post('/login', guards.requireOrigin, requireJsonContentType, parseJson, session.login);
  router.post('/logout', guards.requireOrigin, guards.requireAuth, guards.requireCsrf, session.logout);
  router.get('/me', guards.requireAuth, session.me);
  router.get('/csrf', guards.requireAuth, session.csrf);

  router.use(handleAuthError);
  return router;
}
