import { createPlaylistVisibilityRepository } from './infrastructure/playlist-visibility.repository.js';

export function createPlaylistsModule() {
  const visibility = createPlaylistVisibilityRepository();

  return {
    syncCreatorTrackVisibility(tx, { creatorId, becameVisible }) {
      return visibility.syncCreatorTrackVisibility(tx, { creatorId, becameVisible });
    },
    syncTrackVisibility(tx, { trackId, becameVisible }) {
      return visibility.syncTrackVisibility(tx, { trackId, becameVisible });
    },
  };
}
