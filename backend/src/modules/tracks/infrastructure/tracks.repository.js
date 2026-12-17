import { escapeLikePattern } from '../../../shared/search.js';

const PG_LIKE_ESCAPE = '\\';

const TRACK_SUMMARY_SELECT = {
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

const TRACK_DETAIL_SELECT = {
  ...TRACK_SUMMARY_SELECT,
  lyrics: true,
  description: true,
};

function mapPublicTrackRow(row) {
  return {
    id: row.id,
    title: row.title,
    artistName: row.artistName,
    genreId: row.genreId,
    creatorId: row.creatorId,
    trackType: row.trackType,
    duration: row.duration,
    coverImagePath: row.coverImagePath,
    playCount: row.playCount,
    createdAt: row.createdAt,
    genre: {
      id: row.genreId,
      name: row.genreName,
      slug: row.genreSlug,
    },
    creator: {
      id: row.creatorId,
      username: row.creatorUsername,
    },
  };
}

function mapAdminTrackRow(row) {
  return {
    ...mapPublicTrackRow(row),
    deletedAt: row.deletedAt,
    creator: {
      id: row.creatorId,
      username: row.creatorUsername,
      deletedAt: row.creatorDeletedAt,
    },
  };
}

export function createTracksRepository(prisma) {
  return {
    findGenreById(tx, genreId) {
      return tx.genre.findUnique({
        where: { id: genreId },
        select: { id: true, name: true, slug: true },
      });
    },

    listGenres() {
      return prisma.genre.findMany({
        orderBy: { id: 'asc' },
        select: { id: true, name: true, slug: true, description: true },
      });
    },

    findGenreBySlug(slug) {
      return prisma.genre.findUnique({
        where: { slug },
        select: { id: true, name: true, slug: true, description: true },
      });
    },

    findPublicById(trackId) {
      return prisma.track.findFirst({
        where: {
          id: trackId,
          deletedAt: null,
          creator: { deletedAt: null },
        },
        select: TRACK_DETAIL_SELECT,
      });
    },

    async listTrending({ type, limit }) {
      const queryGroup = (trackType) => prisma.track.findMany({
        where: {
          deletedAt: null,
          creator: { deletedAt: null },
          trackType,
        },
        orderBy: [{ playCount: 'desc' }, { id: 'desc' }],
        take: limit,
        select: TRACK_SUMMARY_SELECT,
      });

      if (type === 'music') {
        return { music: await queryGroup('music'), podcasts: [] };
      }
      if (type === 'podcast') {
        return { music: [], podcasts: await queryGroup('podcast') };
      }
      const [music, podcasts] = await Promise.all([
        queryGroup('music'),
        queryGroup('podcast'),
      ]);
      return { music, podcasts };
    },

    async listPublic({ genreId, type, searchTerms = [], sort = 'newest', page, limit }) {
      const genreIdFilter = genreId ?? null;
      const typeFilter = type ?? null;
      const patterns = searchTerms.map((term) => `%${escapeLikePattern(term)}%`);

      const [{ total }] = await prisma.$queryRaw`
        SELECT COUNT(*)::integer AS total
        FROM public.tracks t
        JOIN public.users u ON u.id = t.creator_id
        WHERE t.deleted_at IS NULL
          AND u.deleted_at IS NULL
          AND (${genreIdFilter}::integer IS NULL OR t.genre_id = ${genreIdFilter}::integer)
          AND (${typeFilter}::text IS NULL OR t.track_type = ${typeFilter}::text)
          AND (
            cardinality(${patterns}::text[]) = 0
            OR NOT EXISTS (
              SELECT 1
              FROM unnest(${patterns}::text[]) AS p(pattern)
              WHERE NOT (t.search_text LIKE p.pattern ESCAPE ${PG_LIKE_ESCAPE}::text)
            )
          )
      `;

      const offset = (page - 1) * limit;
      if (total === 0 || offset >= total) {
        return { items: [], total };
      }

      const rows = sort === 'trending'
        ? await prisma.$queryRaw`
            SELECT
              t.id,
              t.title,
              t.artist_name AS "artistName",
              t.genre_id AS "genreId",
              t.creator_id AS "creatorId",
              t.track_type AS "trackType",
              t.duration,
              t.cover_image_path AS "coverImagePath",
              t.play_count AS "playCount",
              t.created_at AS "createdAt",
              g.name AS "genreName",
              g.slug AS "genreSlug",
              u.username AS "creatorUsername"
            FROM public.tracks t
            JOIN public.genres g ON g.id = t.genre_id
            JOIN public.users u ON u.id = t.creator_id
            WHERE t.deleted_at IS NULL
              AND u.deleted_at IS NULL
              AND (${genreIdFilter}::integer IS NULL OR t.genre_id = ${genreIdFilter}::integer)
              AND (${typeFilter}::text IS NULL OR t.track_type = ${typeFilter}::text)
              AND (
                cardinality(${patterns}::text[]) = 0
                OR NOT EXISTS (
                  SELECT 1
                  FROM unnest(${patterns}::text[]) AS p(pattern)
                  WHERE NOT (t.search_text LIKE p.pattern ESCAPE ${PG_LIKE_ESCAPE}::text)
                )
              )
            ORDER BY t.play_count DESC, t.id DESC
            LIMIT ${limit}::integer
            OFFSET ${offset}::integer
          `
        : await prisma.$queryRaw`
            SELECT
              t.id,
              t.title,
              t.artist_name AS "artistName",
              t.genre_id AS "genreId",
              t.creator_id AS "creatorId",
              t.track_type AS "trackType",
              t.duration,
              t.cover_image_path AS "coverImagePath",
              t.play_count AS "playCount",
              t.created_at AS "createdAt",
              g.name AS "genreName",
              g.slug AS "genreSlug",
              u.username AS "creatorUsername"
            FROM public.tracks t
            JOIN public.genres g ON g.id = t.genre_id
            JOIN public.users u ON u.id = t.creator_id
            WHERE t.deleted_at IS NULL
              AND u.deleted_at IS NULL
              AND (${genreIdFilter}::integer IS NULL OR t.genre_id = ${genreIdFilter}::integer)
              AND (${typeFilter}::text IS NULL OR t.track_type = ${typeFilter}::text)
              AND (
                cardinality(${patterns}::text[]) = 0
                OR NOT EXISTS (
                  SELECT 1
                  FROM unnest(${patterns}::text[]) AS p(pattern)
                  WHERE NOT (t.search_text LIKE p.pattern ESCAPE ${PG_LIKE_ESCAPE}::text)
                )
              )
            ORDER BY t.created_at DESC, t.id DESC
            LIMIT ${limit}::integer
            OFFSET ${offset}::integer
          `;

      return { items: rows.map(mapPublicTrackRow), total };
    },

    async listAdmin({ status = 'all', type, searchTerms = [], page, limit }) {
      const statusFilter = status ?? 'all';
      const typeFilter = type ?? null;
      const patterns = searchTerms.map((term) => `%${escapeLikePattern(term)}%`);

      const [{ total }] = await prisma.$queryRaw`
        SELECT COUNT(*)::integer AS total
        FROM public.tracks t
        WHERE (
          ${statusFilter}::text = 'all'
          OR (${statusFilter}::text = 'active' AND t.deleted_at IS NULL)
          OR (${statusFilter}::text = 'deleted' AND t.deleted_at IS NOT NULL)
        )
          AND (${typeFilter}::text IS NULL OR t.track_type = ${typeFilter}::text)
          AND (
            cardinality(${patterns}::text[]) = 0
            OR NOT EXISTS (
              SELECT 1
              FROM unnest(${patterns}::text[]) AS p(pattern)
              WHERE NOT (t.search_text LIKE p.pattern ESCAPE ${PG_LIKE_ESCAPE}::text)
            )
          )
      `;

      const offset = (page - 1) * limit;
      if (total === 0 || offset >= total) {
        return { items: [], total };
      }

      const rows = await prisma.$queryRaw`
        SELECT
          t.id,
          t.title,
          t.artist_name AS "artistName",
          t.genre_id AS "genreId",
          t.creator_id AS "creatorId",
          t.track_type AS "trackType",
          t.duration,
          t.cover_image_path AS "coverImagePath",
          t.play_count AS "playCount",
          t.created_at AS "createdAt",
          t.deleted_at AS "deletedAt",
          g.name AS "genreName",
          g.slug AS "genreSlug",
          u.username AS "creatorUsername",
          u.deleted_at AS "creatorDeletedAt"
        FROM public.tracks t
        JOIN public.genres g ON g.id = t.genre_id
        JOIN public.users u ON u.id = t.creator_id
        WHERE (
          ${statusFilter}::text = 'all'
          OR (${statusFilter}::text = 'active' AND t.deleted_at IS NULL)
          OR (${statusFilter}::text = 'deleted' AND t.deleted_at IS NOT NULL)
        )
          AND (${typeFilter}::text IS NULL OR t.track_type = ${typeFilter}::text)
          AND (
            cardinality(${patterns}::text[]) = 0
            OR NOT EXISTS (
              SELECT 1
              FROM unnest(${patterns}::text[]) AS p(pattern)
              WHERE NOT (t.search_text LIKE p.pattern ESCAPE ${PG_LIKE_ESCAPE}::text)
            )
          )
        ORDER BY t.created_at DESC, t.id DESC
        LIMIT ${limit}::integer
        OFFSET ${offset}::integer
      `;

      return { items: rows.map(mapAdminTrackRow), total };
    },

    findCreatorIdById(tx, trackId) {
      return tx.track.findUnique({
        where: { id: trackId },
        select: { id: true, creatorId: true },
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

    async upsertListenCooldown(tx, { trackId, userId, guestId, now }) {
      const rows = await tx.$queryRaw`
        INSERT INTO public.listen_cooldowns (track_id, user_id, guest_id, last_counted_at)
        VALUES (
          ${trackId}::integer,
          ${userId ?? null}::integer,
          ${guestId ?? null}::uuid,
          ${now}::timestamptz
        )
        ON CONFLICT ON CONSTRAINT listen_cooldowns_track_listener_key
        DO UPDATE SET last_counted_at = EXCLUDED.last_counted_at
        WHERE public.listen_cooldowns.last_counted_at <= EXCLUDED.last_counted_at - INTERVAL '30 minutes'
        RETURNING last_counted_at AS "lastCountedAt"
      `;
      return rows.length === 1;
    },

    async incrementPlayCount(tx, trackId) {
      const [row] = await tx.$queryRaw`
        UPDATE public.tracks
        SET play_count = play_count + 1
        WHERE id = ${trackId}::integer
        RETURNING play_count AS "playCount"
      `;
      return row.playCount;
    },

    deleteOldListenCooldowns() {
      return prisma.$executeRaw`
        DELETE FROM public.listen_cooldowns
        WHERE last_counted_at < statement_timestamp() - INTERVAL '7 days'
      `;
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
