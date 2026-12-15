import express from 'express';
import { createCreatorController, handleCreatorError } from './creator.controller.js';

export function createCreatorRouter({ creatorService, guards }) {
  const router = express.Router();
  const controller = createCreatorController(creatorService);
  const parseJson = express.json({ limit: '128kb' });

  router.post(
    '/creator-applications',
    guards.requireOrigin,
    guards.requireJsonContentType,
    guards.requireAuth,
    guards.requireCsrf,
    guards.requireRole('listener'),
    parseJson,
    controller.submitApplication,
  );
  router.get(
    '/creator-applications/me',
    guards.requireAuth,
    controller.getMyApplications,
  );
  router.patch(
    '/creator/channel',
    guards.requireOrigin,
    guards.requireJsonContentType,
    guards.requireAuth,
    guards.requireCsrf,
    guards.requireRole('creator'),
    parseJson,
    controller.updateChannel,
  );
  router.get(
    '/admin/creators/pending',
    guards.requireAuth,
    guards.requireRole('admin'),
    controller.listPendingApplications,
  );
  router.patch(
    '/admin/creators/:id/review',
    guards.requireOrigin,
    guards.requireJsonContentType,
    guards.requireAuth,
    guards.requireCsrf,
    guards.requireRole('admin'),
    parseJson,
    controller.reviewApplication,
  );

  router.use(handleCreatorError);
  return router;
}
