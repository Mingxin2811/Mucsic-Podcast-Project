const TRACK_DETAIL_SELECT = {
  id: true,
  title: true,
  artistName: true,
  genreId: true,
  creatorId: true,
  trackType: true,
  duration: true,
  coverImagePath: true,
  playCount: true,
  createdAt: true,
  deletedAt: true,
  lyrics: true,
  description: true,
  genre: {
    select: {
      id: true,
      name: true,
      slug: true,
    },
  },
  creator: {
    select: {
      id: true,
      username: true,
    },
  },
};

export function createTracksRepository(prisma) {
  return {
    findGenreById(tx, genreId) {
      return tx.genre.findUnique({
        where: { id: genreId },
        select: { id: true, name: true, slug: true },
      });
    },

    findOwnerSnapshotById(trackId) {
      return prisma.track.findUnique({
        where: { id: trackId },
        select: { id: true, creatorId: true, deletedAt: true },
      });
    },

    async lockById(tx, trackId) {
      const [row] = await tx.$queryRaw`
        SELECT
          id,
          title,
          artist_name AS "artistName",
          genre_id AS "genreId",
          creator_id AS "creatorId",
          track_type AS "trackType",
          duration,
          audio_file_path AS "audioFilePath",
          cover_image_path AS "coverImagePath",
          search_text AS "searchText",
          play_count AS "playCount",
          created_at AS "createdAt",
          deleted_at AS "deletedAt",
          lyrics,
          description
        FROM public.tracks
        WHERE id = ${trackId}::integer
        FOR UPDATE
      `;
      return row;
    },

    insert(tx, data) {
      return tx.track.create({
        data,
        select: TRACK_DETAIL_SELECT,
      });
    },

    update(tx, trackId, data) {
      return tx.track.update({
        where: { id: trackId },
        data,
        select: TRACK_DETAIL_SELECT,
      });
    },

    markDeleted(tx, trackId, deletedAt) {
      return tx.track.update({
        where: { id: trackId },
        data: { deletedAt },
        select: { id: true, deletedAt: true },
      });
    },

    async listByCreator({ creatorId, type, page, limit }) {
      const where = {
        creatorId,
        deletedAt: null,
        ...(type ? { trackType: type } : {}),
      };
      const total = await prisma.track.count({ where });
      const offset = (page - 1) * limit;
      if (total === 0 || offset >= total) {
        return { items: [], total };
      }
      const items = await prisma.track.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: offset,
        take: limit,
        select: TRACK_DETAIL_SELECT,
      });
      return { items, total };
    },

    async findPlayableAudioById(trackId) {
      const [row] = await prisma.$queryRaw`
        SELECT t.id, t.audio_file_path AS "audioFilePath"
        FROM public.tracks t
        JOIN public.users u ON u.id = t.creator_id
        WHERE t.id = ${trackId}::integer
          AND t.deleted_at IS NULL
          AND u.deleted_at IS NULL
      `;
      return row;
    },

    async findReferencedMediaPaths(tx) {
      const rows = await tx.$queryRaw`
        SELECT audio_file_path AS path FROM public.tracks
        UNION
        SELECT cover_image_path AS path FROM public.tracks WHERE cover_image_path IS NOT NULL
        UNION
        SELECT cover_image_path AS path FROM public.playlists WHERE cover_image_path IS NOT NULL
        UNION
        SELECT avatar_url AS path FROM public.users WHERE avatar_url IS NOT NULL
      `;
      return new Set(rows.map((row) => row.path));
    },
  };
}
