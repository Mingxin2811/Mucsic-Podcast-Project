const PLAYLIST_SELECT = {
  id: true,
  userId: true,
  title: true,
  description: true,
  coverImagePath: true,
  createdAt: true,
  deletedAt: true,
};

export function createPlaylistsRepository(prisma) {
  return {
    listActiveByUserId(userId) {
      return prisma.$queryRaw`
        SELECT
          p.id,
          p.title,
          p.description,
          p.cover_image_path AS "coverImagePath",
          p.created_at AS "createdAt",
          COUNT(pt.track_id) FILTER (
            WHERE t.id IS NOT NULL AND t.deleted_at IS NULL AND u.deleted_at IS NULL
          )::integer AS "trackCount"
        FROM public.playlists p
        LEFT JOIN public.playlist_tracks pt ON pt.playlist_id = p.id
        LEFT JOIN public.tracks t ON t.id = pt.track_id
        LEFT JOIN public.users u ON u.id = t.creator_id
        WHERE p.user_id = ${userId}::integer
          AND p.deleted_at IS NULL
        GROUP BY p.id
        ORDER BY p.created_at DESC, p.id DESC
      `;
    },

    findActiveByIdAndUserId(playlistId, userId) {
      return prisma.playlist.findFirst({
        where: {
          id: playlistId,
          userId,
          deletedAt: null,
        },
        select: PLAYLIST_SELECT,
      });
    },

    listVisibleTracks(playlistId) {
      return prisma.$queryRaw`
        SELECT
          t.id,
          t.title,
          t.artist_name AS "artistName",
          t.cover_image_path AS "coverImagePath",
          t.duration,
          t.track_type AS "trackType",
          t.play_count AS "playCount",
          pt.added_at AS "addedAt"
        FROM public.playlist_tracks pt
        JOIN public.tracks t ON t.id = pt.track_id
        JOIN public.users u ON u.id = t.creator_id
        WHERE pt.playlist_id = ${playlistId}::integer
          AND t.deleted_at IS NULL
          AND u.deleted_at IS NULL
        ORDER BY pt.sort_order ASC
      `;
    },

    create(tx, { userId, title, description, createdAt }) {
      return tx.playlist.create({
        data: {
          userId,
          title,
          description,
          coverImagePath: null,
          createdAt,
        },
        select: PLAYLIST_SELECT,
      });
    },

    async lockById(tx, playlistId) {
      const [row] = await tx.$queryRaw`
        SELECT
          id,
          user_id AS "userId",
          title,
          description,
          cover_image_path AS "coverImagePath",
          created_at AS "createdAt",
          deleted_at AS "deletedAt"
        FROM public.playlists
        WHERE id = ${playlistId}::integer
        FOR UPDATE
      `;
      return row;
    },

    updateMetadata(tx, playlistId, data) {
      return tx.playlist.update({
        where: { id: playlistId },
        data,
        select: PLAYLIST_SELECT,
      });
    },

    async countVisibleTracks(tx, playlistId) {
      const [{ count }] = await tx.$queryRaw`
        SELECT COUNT(*)::integer AS count
        FROM public.playlist_tracks pt
        JOIN public.tracks t ON t.id = pt.track_id
        JOIN public.users u ON u.id = t.creator_id
        WHERE pt.playlist_id = ${playlistId}::integer
          AND t.deleted_at IS NULL
          AND u.deleted_at IS NULL
      `;
      return count;
    },

    markDeleted(tx, playlistId, deletedAt) {
      return tx.playlist.update({
        where: { id: playlistId },
        data: { deletedAt },
        select: { id: true, deletedAt: true },
      });
    },

    async findVisibleTrackById(tx, trackId) {
      const [row] = await tx.$queryRaw`
        SELECT t.id
        FROM public.tracks t
        JOIN public.users u ON u.id = t.creator_id
        WHERE t.id = ${trackId}::integer
          AND t.deleted_at IS NULL
          AND u.deleted_at IS NULL
      `;
      return row;
    },

    listLinksWithVisibility(tx, playlistId) {
      return tx.$queryRaw`
        SELECT
          pt.track_id AS "trackId",
          pt.sort_order AS "sortOrder",
          (t.deleted_at IS NULL AND u.deleted_at IS NULL) AS "isVisible"
        FROM public.playlist_tracks pt
        JOIN public.tracks t ON t.id = pt.track_id
        JOIN public.users u ON u.id = t.creator_id
        WHERE pt.playlist_id = ${playlistId}::integer
        ORDER BY pt.sort_order ASC
      `;
    },

    insertPlaylistTrack(tx, { playlistId, trackId, sortOrder, addedAt }) {
      return tx.$executeRaw`
        INSERT INTO public.playlist_tracks (playlist_id, track_id, sort_order, added_at)
        VALUES (${playlistId}::integer, ${trackId}::integer, ${sortOrder}::integer, ${addedAt}::timestamptz)
      `;
    },

    async deletePlaylistTrack(tx, { playlistId, trackId }) {
      const rows = await tx.$queryRaw`
        DELETE FROM public.playlist_tracks
        WHERE playlist_id = ${playlistId}::integer
          AND track_id = ${trackId}::integer
        RETURNING track_id AS "trackId"
      `;
      return rows.length > 0;
    },

    async applySortOrders(tx, playlistId, orderedTrackIds) {
      if (orderedTrackIds.length === 0) return;
      const sortOrders = orderedTrackIds.map((_, index) => index + 1);
      await tx.$executeRaw`
        UPDATE public.playlist_tracks AS pt
        SET sort_order = v.sort_order
        FROM unnest(${orderedTrackIds}::integer[], ${sortOrders}::integer[]) AS v(track_id, sort_order)
        WHERE pt.playlist_id = ${playlistId}::integer
          AND pt.track_id = v.track_id
      `;
    },
  };
}
