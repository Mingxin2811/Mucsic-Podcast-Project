import { createMediaStorage } from '../../shared/media-storage.js';
import { databaseNow, withTransaction } from '../../shared/postgres.js';
import {
  runListenCooldownCleanupOnce,
  scheduleListenCooldownCleanup,
} from './application/listen-cooldown-cleanup.js';
import { runMediaCleanupOnce, scheduleMediaCleanup } from './application/media-cleanup.js';
import { createTracksService } from './application/tracks.service.js';
import { createPublicImagesRouter, createTracksRouter } from './http/tracks.routes.js';
import { createMediaProcessor } from './infrastructure/media-processor.js';
import { createTracksRepository } from './infrastructure/tracks.repository.js';

export function createTracksModule({
  prisma,
  config,
  guards,
  userAccess,
  getCreatorProfile,
  getCreatorProfiles,
  syncTrackVisibility,
  mediaStorage,
  mediaLimiter,
  imageProcessor,
}) {
  const tracks = createTracksRepository(prisma);
  const storage = mediaStorage ?? createMediaStorage(config.mediaRoot);
  const processor = createMediaProcessor({
    ffmpegPath: config.ffmpegPath,
    ffprobePath: config.ffprobePath,
    limiter: mediaLimiter,
    imageProcessor,
  });
  const service = createTracksService({
    tracks,
    storage,
    processor,
    userAccess,
    getCreatorProfile,
    getCreatorProfiles,
    syncTrackVisibility,
    withTransaction: (run) => withTransaction(prisma, run),
    databaseNow,
  });

  return {
    router: createTracksRouter({
      service,
      storage,
      processor,
      guards,
      guestCookieSecret: config.guestCookieSecret,
      secureCookie: Boolean(config.appOrigin?.startsWith('https://')),
    }),
    publicImagesRouter: createPublicImagesRouter({ service, storage, processor }),
    startMediaCleanup() {
      return scheduleMediaCleanup(() =>
        runMediaCleanupOnce({ prisma, storage, tracksRepository: tracks }),
      );
    },
    startListenCooldownCleanup() {
      return scheduleListenCooldownCleanup(() =>
        runListenCooldownCleanupOnce({ tracksRepository: tracks }),
      );
    },
  };
}
