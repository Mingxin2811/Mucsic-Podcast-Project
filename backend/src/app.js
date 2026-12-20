import { once } from 'node:events';
import { promisify } from 'node:util';
import express from 'express';
import { createDatabasePool, createPrismaClient } from './config/database.js';
import { createAuthModule } from './modules/auth/index.js';
import { createCreatorModule } from './modules/creator/index.js';
import { createPlaylistsModule } from './modules/playlists/index.js';
import { createTracksModule } from './modules/tracks/index.js';
import { createImageProcessor, createMediaConcurrencyLimiter } from './shared/media-processor.js';
import { createMediaStorage } from './shared/media-storage.js';

export async function startServer(config, { createMailTransport } = {}) {
  const { databaseUrl, host, port } = config;
  const app = express();
  app.disable('x-powered-by');

  const pool = createDatabasePool(databaseUrl);
  const prisma = createPrismaClient(pool);
  const mediaStorage = createMediaStorage(config.mediaRoot);
  const mediaLimiter = createMediaConcurrencyLimiter();
  const imageProcessor = createImageProcessor({ limiter: mediaLimiter });
  let playlists;
  let creator;
  const auth = createAuthModule({
    prisma,
    config,
    createMailTransport,
    getCreatorProfile: (userId) => creator.getProfileSummary(userId),
    getCreatorProfiles: (userIds) => creator.getProfileSummaries(userIds),
    syncPlaylistVisibilityForCreator: (tx, payload) => playlists.syncCreatorTrackVisibility(tx, payload),
    mediaStorage,
    imageProcessor,
  });
  creator = createCreatorModule({
    prisma,
    guards: auth.guards,
    userAccess: auth.userAccess,
  });
  playlists = createPlaylistsModule({
    prisma,
    guards: auth.guards,
    userAccess: auth.userAccess,
  });
  const tracks = createTracksModule({
    prisma,
    config,
    guards: auth.guards,
    userAccess: auth.userAccess,
    getCreatorProfile: (userId) => creator.getProfileSummary(userId),
    getCreatorProfiles: (userIds) => creator.getProfileSummaries(userIds),
    syncTrackVisibility: (tx, payload) => playlists.syncTrackVisibility(tx, payload),
    mediaStorage,
    mediaLimiter,
    imageProcessor,
  });
  app.use('/api/auth', auth.router);
  app.use('/api', auth.adminRouter);
  app.use('/api', creator.router);
  app.use('/api', playlists.router);
  app.use('/api', tracks.router);
  app.use('/uploads/images', tracks.publicImagesRouter);

  async function closeDatabase() {
    try {
      await prisma.$disconnect();
    } finally {
      await pool.end();
    }
  }

  let server;
  try {
    await prisma.$queryRaw`SELECT 1`;
    server = app.listen(port, host);
    await once(server, 'listening');
  } catch (error) {
    await closeDatabase();
    throw error;
  }

  const stopOtpCleanup = auth.startOtpCleanup();
  const stopMediaCleanup = tracks.startMediaCleanup();
  const stopListenCooldownCleanup = tracks.startListenCooldownCleanup();
  return {
    server,
    async close() {
      const cleanup = stopOtpCleanup();
      const mediaCleanup = stopMediaCleanup();
      const listenCooldownCleanup = stopListenCooldownCleanup();
      try {
        await promisify(server.close).call(server);
      } finally {
        await cleanup;
        await mediaCleanup;
        await listenCooldownCleanup;
        await auth.drainDeliveries();
        await closeDatabase();
      }
    },
  };
}
