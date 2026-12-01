import express from 'express';
import { checkRegistrationHeaders, createRegistrationController, handleRegistrationError } from './auth.controller.js';

export function createRegistrationRouter(service, appOrigin) {
  const router = express.Router();
  const controller = createRegistrationController(service);
  const checkHeaders = checkRegistrationHeaders(appOrigin);
  const parseJson = express.json({ limit: '128kb' });

  router.post('/register', checkHeaders, parseJson, controller.register);
  router.post('/verify-email', checkHeaders, parseJson, controller.verify);
  router.post('/resend-verification', checkHeaders, parseJson, controller.resend);
  router.use(handleRegistrationError);
  return router;
}
