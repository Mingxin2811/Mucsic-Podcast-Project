import express from 'express';
import {
  createTracksController,
  handleTracksError,
  requireJsonOrMultipartContentType,
  requireMultipartContentType,
} from './tracks.controller.js';

export function createTracksRouter({
  service,
  storage,
  processor,
  guards,
  guestCookieSecret,
  secureCookie = false,
}) {
  const router = express.Router();
  const controller = createTracksController({
    service,
    storage,
    processor,
    guestCookieSecret,
    secureCookie,
  });
  const parseJson = express.json({ limit: '128kb' });

  router.get('/genres', controller.listGenres);
  router.get('/genres/:slug', controller.getGenreBySlug);
  router.get('/tracks', controller.listTracks);
  router.get('/tracks/trending', controller.getTrendingTracks);
  router.get(
    '/tracks/my-uploads',
    guards.requireAuth,
    guards.requireRole('creator', 'admin'),
    controller.listMyUploads,
  );
  router.get('/tracks/:id', controller.getTrackById);
  router.post(
    '/tracks/:id/play',
    guards.requireOrigin,
    guards.requireJsonContentType,
    guards.optionalAuth,
    guards.requireCsrfIfAuthenticated,
    parseJson,
    controller.recordPlay,
  );
  router.post(
    '/tracks',
    guards.requireOrigin,
    requireMultipartContentType,
    guards.requireAuth,
    guards.requireCsrf,
    guards.requireRole('creator', 'admin'),
    controller.uploadTrack,
  );
  router.patch(
    '/tracks/:id',
    guards.requireOrigin,
    requireJsonOrMultipartContentType,
    guards.requireAuth,
    guards.requireCsrf,
    guards.requireRole('creator', 'admin'),
    controller.updateTrack,
  );
  router.delete(
    '/tracks/:id',
    guards.requireOrigin,
    guards.requireAuth,
    guards.requireCsrf,
    guards.requireRole('creator', 'admin'),
    controller.deleteTrack,
  );
  router.head('/tracks/:id/audio', controller.headAudio);
  router.get('/tracks/:id/audio', controller.streamAudio);

  router.get(
    '/admin/tracks',
    guards.requireAuth,
    guards.requireRole('admin'),
    controller.listAdminTracks,
  );
  router.delete(
    '/admin/tracks/:id',
    guards.requireOrigin,
    guards.requireAuth,
    guards.requireCsrf,
    guards.requireRole('admin'),
    controller.deleteAdminTrack,
  );

  router.use(handleTracksError);
  return router;
}

export function createPublicImagesRouter({ service, storage, processor }) {
  const router = express.Router();
  const controller = createTracksController({ service, storage, processor });

  router.head('/:filename', controller.servePublicImage);
  router.get('/:filename', controller.servePublicImage);
  return router;
}
