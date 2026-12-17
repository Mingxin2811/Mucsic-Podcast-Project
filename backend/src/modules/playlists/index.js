import { databaseNow, withTransaction } from '../../shared/postgres.js';
import { createPlaylistsService } from './application/playlists.service.js';
import { createPlaylistsRouter } from './http/playlists.routes.js';
import { createPlaylistVisibilityRepository } from './infrastructure/playlist-visibility.repository.js';
import { createPlaylistsRepository } from './infrastructure/playlists.repository.js';

export function createPlaylistsModule({ prisma, guards, userAccess } = {}) {
  const visibility = createPlaylistVisibilityRepository();
  const playlistsService = prisma && userAccess
    ? createPlaylistsService({
      playlists: createPlaylistsRepository(prisma),
      userAccess,
      withTransaction: (run) => withTransaction(prisma, run),
      databaseNow,
    })
    : undefined;

  return {
    router: playlistsService && guards
      ? createPlaylistsRouter({ playlistsService, guards })
      : undefined,
    syncCreatorTrackVisibility(tx, { creatorId, becameVisible }) {
      return visibility.syncCreatorTrackVisibility(tx, { creatorId, becameVisible });
    },
    syncTrackVisibility(tx, { trackId, becameVisible }) {
      return visibility.syncTrackVisibility(tx, { trackId, becameVisible });
    },
  };
}
