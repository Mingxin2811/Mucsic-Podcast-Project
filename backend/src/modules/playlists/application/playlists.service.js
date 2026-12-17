import { acquirePlaylistVisibilityLock } from '../../../shared/postgres.js';

export const DEFAULT_PLAYLIST_COVER_URL = '/uploads/images/default-playlist.png';
const DEFAULT_TRACK_COVER_URL = '/uploads/images/default-cover.png';

export class PlaylistError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

function unauthenticated(message = 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.') {
  return new PlaylistError('UNAUTHENTICATED', message);
}

function notFound(message = 'Không tìm thấy playlist.') {
  return new PlaylistError('NOT_FOUND', message);
}

function conflict(message) {
  return new PlaylistError('CONFLICT', message);
}

function isActiveVerified(user) {
  return Boolean(user && user.emailVerifiedAt && !user.deletedAt);
}

function formatPlaylistSummary(record, trackCount) {
  return {
    id: record.id,
    title: record.title,
    description: record.description ?? null,
    coverImagePath: record.coverImagePath ?? DEFAULT_PLAYLIST_COVER_URL,
    trackCount,
    createdAt: record.createdAt.toISOString(),
  };
}

function formatPlaylistTrack(track, index) {
  return {
    id: track.id,
    title: track.title,
    artistName: track.artistName,
    coverImagePath: track.coverImagePath ?? DEFAULT_TRACK_COVER_URL,
    duration: track.duration,
    trackType: track.trackType,
    playCount: track.playCount,
    audioUrl: `/api/tracks/${track.id}/audio`,
    sortOrder: index + 1,
    addedAt: track.addedAt.toISOString(),
  };
}

export function createPlaylistsService({
  playlists,
  userAccess,
  withTransaction,
  databaseNow,
}) {
  return {
    async listMyPlaylists({ userId }) {
      const rows = await playlists.listActiveByUserId(userId);
      return rows.map((row) => formatPlaylistSummary(row, row.trackCount));
    },

    async createPlaylist({ userId, title, description }) {
      const created = await withTransaction(async (tx) => {
        const user = await userAccess.lockAccountById(tx, userId);
        if (!isActiveVerified(user)) throw unauthenticated();

        const createdAt = await databaseNow(tx);
        return playlists.create(tx, {
          userId,
          title,
          description,
          createdAt,
        });
      });

      return formatPlaylistSummary(created, 0);
    },

    async getMyPlaylistDetail({ userId, playlistId }) {
      const playlist = await playlists.findActiveByIdAndUserId(playlistId, userId);
      if (!playlist) throw notFound();

      const visibleTracks = await playlists.listVisibleTracks(playlist.id);
      return {
        ...formatPlaylistSummary(playlist, visibleTracks.length),
        tracks: visibleTracks.map(formatPlaylistTrack),
      };
    },

    async updatePlaylist({
      userId,
      playlistId,
      hasTitle,
      title,
      hasDescription,
      description,
    }) {
      return withTransaction(async (tx) => {
        const user = await userAccess.lockAccountById(tx, userId);
        if (!isActiveVerified(user)) throw unauthenticated();

        const playlist = await playlists.lockById(tx, playlistId);
        if (!playlist || playlist.userId !== userId || playlist.deletedAt !== null) {
          throw notFound();
        }

        const data = {};
        if (hasTitle) data.title = title;
        if (hasDescription) data.description = description;

        const updated = await playlists.updateMetadata(tx, playlist.id, data);
        const trackCount = await playlists.countVisibleTracks(tx, playlist.id);
        return formatPlaylistSummary(updated, trackCount);
      });
    },

    async deletePlaylist({ userId, playlistId }) {
      await withTransaction(async (tx) => {
        await acquirePlaylistVisibilityLock(tx, 'shared');
        const user = await userAccess.lockAccountById(tx, userId);
        if (!isActiveVerified(user)) throw unauthenticated();

        const playlist = await playlists.lockById(tx, playlistId);
        if (!playlist || playlist.userId !== userId) {
          throw notFound();
        }
        if (playlist.deletedAt !== null) return;

        const deletedAt = await databaseNow(tx);
        await playlists.markDeleted(tx, playlist.id, deletedAt);
      });
    },

    async addTrackToPlaylist({ userId, playlistId, trackId }) {
      return withTransaction(async (tx) => {
        await acquirePlaylistVisibilityLock(tx, 'shared');
        const user = await userAccess.lockAccountById(tx, userId);
        if (!isActiveVerified(user)) throw unauthenticated();

        const playlist = await playlists.lockById(tx, playlistId);
        if (!playlist || playlist.userId !== userId || playlist.deletedAt !== null) {
          throw notFound();
        }

        const track = await playlists.findVisibleTrackById(tx, trackId);
        if (!track) {
          throw notFound('Không tìm thấy tác phẩm.');
        }

        const links = await playlists.listLinksWithVisibility(tx, playlist.id);
        const visibleLinks = links.filter((link) => link.isVisible);
        const hiddenLinks = links.filter((link) => !link.isVisible);

        const existingIndex = visibleLinks.findIndex((link) => link.trackId === trackId);
        if (existingIndex >= 0) {
          return {
            created: false,
            data: {
              playlistId: playlist.id,
              trackId,
              sortOrder: existingIndex + 1,
            },
          };
        }

        const targetOrder = visibleLinks.length + 1;
        const addedAt = await databaseNow(tx);
        await playlists.insertPlaylistTrack(tx, {
          playlistId: playlist.id,
          trackId,
          sortOrder: targetOrder,
          addedAt,
        });

        const needsReindex = hiddenLinks.length > 0
          || visibleLinks.some((link, index) => link.sortOrder !== index + 1);
        if (needsReindex) {
          const finalTrackIds = [
            ...visibleLinks.map((link) => link.trackId),
            trackId,
            ...hiddenLinks.map((link) => link.trackId),
          ];
          await playlists.applySortOrders(tx, playlist.id, finalTrackIds);
        }

        return {
          created: true,
          data: {
            playlistId: playlist.id,
            trackId,
            sortOrder: targetOrder,
          },
        };
      });
    },

    async removeTrackFromPlaylist({ userId, playlistId, trackId }) {
      await withTransaction(async (tx) => {
        await acquirePlaylistVisibilityLock(tx, 'shared');
        const user = await userAccess.lockAccountById(tx, userId);
        if (!isActiveVerified(user)) throw unauthenticated();

        const playlist = await playlists.lockById(tx, playlistId);
        if (!playlist || playlist.userId !== userId || playlist.deletedAt !== null) {
          throw notFound();
        }

        const removed = await playlists.deletePlaylistTrack(tx, {
          playlistId: playlist.id,
          trackId,
        });
        if (!removed) return;

        const remaining = await playlists.listLinksWithVisibility(tx, playlist.id);
        const reordered = [
          ...remaining.filter((link) => link.isVisible),
          ...remaining.filter((link) => !link.isVisible),
        ];
        if (reordered.some((link, index) => link.sortOrder !== index + 1)) {
          await playlists.applySortOrders(
            tx,
            playlist.id,
            reordered.map((link) => link.trackId),
          );
        }
      });
    },

    async reorderPlaylistTracks({ userId, playlistId, trackIds }) {
      return withTransaction(async (tx) => {
        await acquirePlaylistVisibilityLock(tx, 'shared');
        const user = await userAccess.lockAccountById(tx, userId);
        if (!isActiveVerified(user)) throw unauthenticated();

        const playlist = await playlists.lockById(tx, playlistId);
        if (!playlist || playlist.userId !== userId || playlist.deletedAt !== null) {
          throw notFound();
        }

        const links = await playlists.listLinksWithVisibility(tx, playlist.id);
        const visibleLinks = links.filter((link) => link.isVisible);
        const hiddenLinks = links.filter((link) => !link.isVisible);
        const visibleSet = new Set(visibleLinks.map((link) => link.trackId));

        if (trackIds.length !== visibleLinks.length || !trackIds.every((id) => visibleSet.has(id))) {
          throw conflict('Danh sách tác phẩm hiển thị trong playlist đã thay đổi, vui lòng tải lại.');
        }

        const finalTrackIds = [...trackIds, ...hiddenLinks.map((link) => link.trackId)];
        const changed = finalTrackIds.some(
          (id, index) => links[index]?.trackId !== id || links[index]?.sortOrder !== index + 1,
        );
        if (changed) {
          await playlists.applySortOrders(tx, playlist.id, finalTrackIds);
        }

        return {
          playlistId: playlist.id,
          trackIds,
        };
      });
    },
  };
}
