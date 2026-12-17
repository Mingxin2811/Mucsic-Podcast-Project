import express from 'express';
import { createPlaylistsController, handlePlaylistError } from './playlists.controller.js';

export function createPlaylistsRouter({ playlistsService, guards }) {
  const router = express.Router();
  const controller = createPlaylistsController(playlistsService);
  const parseJson = express.json({ limit: '128kb' });

  router.get(
    '/playlists',
    guards.requireAuth,
    controller.listMyPlaylists,
  );
  router.post(
    '/playlists',
    guards.requireOrigin,
    guards.requireJsonContentType,
    guards.requireAuth,
    guards.requireCsrf,
    parseJson,
    controller.createPlaylist,
  );
  router.get(
    '/playlists/:id',
    guards.requireAuth,
    controller.getMyPlaylistDetail,
  );
  router.patch(
    '/playlists/:id',
    guards.requireOrigin,
    guards.requireJsonContentType,
    guards.requireAuth,
    guards.requireCsrf,
    parseJson,
    controller.updatePlaylist,
  );
  router.delete(
    '/playlists/:id',
    guards.requireOrigin,
    guards.requireAuth,
    guards.requireCsrf,
    controller.deletePlaylist,
  );
  router.post(
    '/playlists/:id/tracks',
    guards.requireOrigin,
    guards.requireJsonContentType,
    guards.requireAuth,
    guards.requireCsrf,
    parseJson,
    controller.addTrackToPlaylist,
  );
  router.delete(
    '/playlists/:id/tracks/:trackId',
    guards.requireOrigin,
    guards.requireAuth,
    guards.requireCsrf,
    controller.removeTrackFromPlaylist,
  );
  router.patch(
    '/playlists/:id/order',
    guards.requireOrigin,
    guards.requireJsonContentType,
    guards.requireAuth,
    guards.requireCsrf,
    parseJson,
    controller.reorderPlaylistTracks,
  );

  router.use(handlePlaylistError);
  return router;
}
