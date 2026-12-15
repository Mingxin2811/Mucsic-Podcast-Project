import { once } from 'node:events';
import { promisify } from 'node:util';
import express from 'express';
import { createDatabasePool, createPrismaClient } from './config/database.js';
import { createAuthModule } from './modules/auth/index.js';
import { createCreatorModule } from './modules/creator/index.js';
import { createPlaylistsModule } from './modules/playlists/index.js';

export async function startServer(config, { createMailTransport } = {}) {
  const { databaseUrl, host, port } = config;
  const app = express();
  app.disable('x-powered-by');

  const pool = createDatabasePool(databaseUrl);
  const prisma = createPrismaClient(pool);
  const playlists = createPlaylistsModule();
  let creator;
  const auth = createAuthModule({
    prisma,
    config,
    createMailTransport,
    getCreatorProfile: (userId) => creator.getProfileSummary(userId),
    getCreatorProfiles: (userIds) => creator.getProfileSummaries(userIds),
    syncPlaylistVisibilityForCreator: (tx, payload) => playlists.syncCreatorTrackVisibility(tx, payload),
  });
  creator = createCreatorModule({
    prisma,
    guards: auth.guards,
    userAccess: auth.userAccess,
  });
  app.use('/api/auth', auth.router);
  app.use('/api', auth.adminRouter);
  app.use('/api', creator.router);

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
  return {
    server,
    async close() {
      const cleanup = stopOtpCleanup();
      try {
        await promisify(server.close).call(server);
      } finally {
        await cleanup;
        await auth.drainDeliveries();
        await closeDatabase();
      }
    },
  };
}
