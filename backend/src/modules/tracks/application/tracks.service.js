import { open } from 'node:fs/promises';
import {
  acquireMediaLifecycleLock,
  acquirePlaylistVisibilityLock,
  isDatabaseUnavailable,
} from '../../../shared/postgres.js';
import { normalizeSearchText } from '../../../shared/search.js';
import { DEFAULT_COVER_URL } from '../infrastructure/media-storage.js';

const ALLOWED_UPLOAD_ROLES = new Set(['creator', 'admin']);
const MUSIC_DESCRIPTION_MAX_LENGTH = 5000;
const PODCAST_DESCRIPTION_MAX_LENGTH = 20000;
const MUSIC_LYRICS_MAX_LENGTH = 20000;

export class TrackError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

function unauthenticated(message = 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.') {
  return new TrackError('UNAUTHENTICATED', message);
}

function forbidden(message = 'Bạn không có quyền thực hiện thao tác này.') {
  return new TrackError('FORBIDDEN', message);
}

function notFound(message = 'Không tìm thấy tác phẩm yêu cầu.') {
  return new TrackError('NOT_FOUND', message);
}

function validationError(fields, message = 'Dữ liệu đầu vào không hợp lệ.') {
  return new TrackError('VALIDATION_ERROR', message, { fields });
}

function isActiveVerified(user) {
  return Boolean(user && user.emailVerifiedAt && !user.deletedAt);
}

function codePointLength(value) {
  return Array.from(value).length;
}

function validateTextByTrackType(trackType, { hasLyrics, lyrics, hasDescription, description }) {
  const fields = [];
  if (trackType === 'music') {
    if (hasLyrics && lyrics !== null && codePointLength(lyrics) > MUSIC_LYRICS_MAX_LENGTH) {
      fields.push({ field: 'body.lyrics', reason: 'Lời bài hát tối đa 20.000 ký tự.' });
    }
    if (hasDescription && description !== null && codePointLength(description) > MUSIC_DESCRIPTION_MAX_LENGTH) {
      fields.push({ field: 'body.description', reason: 'Mô tả bài hát tối đa 5.000 ký tự.' });
    }
  } else {
    if (hasLyrics && lyrics !== null) {
      fields.push({ field: 'body.lyrics', reason: 'Podcast không hỗ trợ lời bài hát.' });
    }
    if (hasDescription && description !== null && codePointLength(description) > PODCAST_DESCRIPTION_MAX_LENGTH) {
      fields.push({ field: 'body.description', reason: 'Mô tả podcast tối đa 20.000 ký tự.' });
    }
  }
  if (fields.length) throw validationError(fields);
}

function formatGenre(record) {
  return {
    id: record.id,
    name: record.name,
    slug: record.slug,
    description: record.description ?? null,
  };
}

function formatTrackSummary(record, channelName) {
  return {
    id: record.id,
    title: record.title,
    artistName: record.artistName,
    coverImagePath: record.coverImagePath ?? DEFAULT_COVER_URL,
    duration: record.duration,
    trackType: record.trackType,
    playCount: record.playCount,
    genre: {
      id: record.genre.id,
      name: record.genre.name,
      slug: record.genre.slug,
    },
    creator: {
      id: record.creator.id,
      username: record.creator.username,
      channelName: channelName ?? null,
    },
    audioUrl: `/api/tracks/${record.id}/audio`,
    createdAt: record.createdAt.toISOString(),
  };
}

function formatTrackDetail(record, channelName) {
  return {
    ...formatTrackSummary(record, channelName),
    lyrics: record.trackType === 'podcast' ? null : (record.lyrics ?? null),
    description: record.description ?? null,
  };
}

function formatAdminTrack(record, channelName) {
  return {
    id: record.id,
    title: record.title,
    artistName: record.artistName,
    trackType: record.trackType,
    duration: record.duration,
    playCount: record.playCount,
    coverImagePath: record.coverImagePath ?? DEFAULT_COVER_URL,
    createdAt: record.createdAt.toISOString(),
    deletedAt: record.deletedAt ? record.deletedAt.toISOString() : null,
    genre: {
      id: record.genre.id,
      name: record.genre.name,
      slug: record.genre.slug,
    },
    creator: {
      id: record.creator.id,
      username: record.creator.username,
      channelName: channelName ?? null,
      deletedAt: record.creator.deletedAt ? record.creator.deletedAt.toISOString() : null,
    },
  };
}

export function createTracksService({
  tracks,
  storage,
  processor,
  userAccess,
  getCreatorProfile,
  getCreatorProfiles,
  syncTrackVisibility,
  withTransaction,
  databaseNow,
}) {
  async function attachCreatorChannels(records) {
    if (records.length === 0) return [];
    const creatorIds = records.map((record) => record.creatorId);
    const profiles = getCreatorProfiles
      ? await getCreatorProfiles(creatorIds)
      : new Map();
    return records.map((record) =>
      formatTrackSummary(record, profiles.get(record.creatorId)?.channelName ?? null),
    );
  }
  async function reconcileUncertainPublish(publishedPaths) {
    if (!publishedPaths.length) return { checked: true, deleted: [] };
    const deleted = [];
    await withTransaction(async (tx) => {
      await acquireMediaLifecycleLock(tx);
      const referenced = await tracks.findReferencedMediaPaths(tx);
      for (const storageKey of publishedPaths) {
        if (!referenced.has(storageKey)) {
          await storage.removePublishedPath(storageKey);
          deleted.push(storageKey);
        }
      }
    });
    return { checked: true, deleted };
  }

  async function handlePublishError(error, publishedPaths) {
    if (!publishedPaths.length) return;
    if (isDatabaseUnavailable(error)) {
      try {
        await reconcileUncertainPublish(publishedPaths);
      } catch {
        // Keep files until DB is reachable or scheduled cleanup confirms they are unreferenced.
      }
      return;
    }
    for (const storageKey of publishedPaths) {
      try {
        await storage.removePublishedPath(storageKey);
      } catch {
        // Leave cleanup to scheduled sweep if unlink fails.
      }
    }
  }

  return {
    reconcileUncertainPublish,

    async uploadTrack({ userId, metadata, audioFile, coverFile, op }) {
      validateTextByTrackType(metadata.trackType, {
        hasLyrics: true,
        lyrics: metadata.lyrics,
        hasDescription: true,
        description: metadata.description,
      });

      const { duration } = await processor.inspectAndVerifyAudio({
        tempPath: audioFile.path,
        originalName: audioFile.originalname,
        declaredMime: audioFile.mimetype,
        size: audioFile.size,
      });

      let processedCover = null;
      if (coverFile) {
        processedCover = await processor.validateAndReencodeCover({
          tempPath: coverFile.path,
          originalName: coverFile.originalname,
          declaredMime: coverFile.mimetype,
          size: coverFile.size,
          outputDir: op.tempDir,
        });
      }

      const publishedPaths = [];
      let created;
      try {
        created = await withTransaction(async (tx) => {
          await acquireMediaLifecycleLock(tx);

          const user = await userAccess.lockAccountById(tx, userId);
          if (!isActiveVerified(user)) throw unauthenticated();
          if (!ALLOWED_UPLOAD_ROLES.has(user.role)) {
            throw forbidden('Chỉ Creator đã duyệt hoặc Admin mới có thể tải lên tác phẩm.');
          }

          const genre = await tracks.findGenreById(tx, metadata.genreId);
          if (!genre) {
            throw validationError([{ field: 'body.genreId', reason: 'Thể loại không tồn tại.' }]);
          }

          const audioFilePath = await storage.publishAudio(op, audioFile.path);
          publishedPaths.push(audioFilePath);

          let coverImagePath = null;
          if (processedCover) {
            coverImagePath = await storage.publishCover(op, processedCover.outputPath, processedCover.ext);
            publishedPaths.push(coverImagePath);
          }

          const createdAt = await databaseNow(tx);
          return tracks.insert(tx, {
            title: metadata.title,
            artistName: metadata.artistName,
            genreId: metadata.genreId,
            creatorId: user.id,
            trackType: metadata.trackType,
            duration,
            audioFilePath,
            coverImagePath,
            searchText: normalizeSearchText(`${metadata.title} ${metadata.artistName}`),
            playCount: 0,
            createdAt,
            lyrics: metadata.trackType === 'podcast' ? null : metadata.lyrics,
            description: metadata.description,
          });
        });
      } catch (error) {
        await handlePublishError(error, publishedPaths);
        throw error;
      }

      const creatorProfile = getCreatorProfile ? await getCreatorProfile(created.creatorId) : null;
      return formatTrackDetail(created, creatorProfile?.channelName ?? null);
    },

    async checkTrackEditable({ userId, role, trackId }) {
      const snapshot = await tracks.findOwnerSnapshotById(trackId);
      if (!snapshot || snapshot.deletedAt !== null) {
        throw notFound();
      }
      if (role !== 'admin' && snapshot.creatorId !== userId) {
        throw notFound();
      }
    },

    async updateTrack({ userId, trackId, metadata, coverFile, resetCover = false, op }) {
      let processedCover = null;
      if (coverFile) {
        processedCover = await processor.validateAndReencodeCover({
          tempPath: coverFile.path,
          originalName: coverFile.originalname,
          declaredMime: coverFile.mimetype,
          size: coverFile.size,
          outputDir: op.tempDir,
        });
      }

      const touchesCover = Boolean(processedCover) || resetCover;
      const publishedPaths = [];
      let updated;
      try {
        updated = await withTransaction(async (tx) => {
          if (touchesCover) {
            await acquireMediaLifecycleLock(tx);
          }

          const user = await userAccess.lockAccountById(tx, userId);
          if (!isActiveVerified(user)) throw unauthenticated();
          if (!ALLOWED_UPLOAD_ROLES.has(user.role)) {
            throw forbidden('Bạn không có quyền chỉnh sửa tác phẩm.');
          }

          const existing = await tracks.lockById(tx, trackId);
          if (!existing || existing.deletedAt !== null) {
            throw notFound();
          }
          if (user.role !== 'admin' && existing.creatorId !== user.id) {
            throw notFound();
          }

          validateTextByTrackType(existing.trackType, {
            hasLyrics: metadata.hasLyrics,
            lyrics: metadata.lyrics,
            hasDescription: metadata.hasDescription,
            description: metadata.description,
          });

          if (metadata.hasGenreId) {
            const genre = await tracks.findGenreById(tx, metadata.genreId);
            if (!genre) {
              throw validationError([{ field: 'body.genreId', reason: 'Thể loại không tồn tại.' }]);
            }
          }

          const nextData = {};
          const nextTitle = metadata.hasTitle ? metadata.title : existing.title;
          const nextArtistName = metadata.hasArtistName ? metadata.artistName : existing.artistName;

          if (metadata.hasTitle) nextData.title = nextTitle;
          if (metadata.hasArtistName) nextData.artistName = nextArtistName;
          if (metadata.hasTitle || metadata.hasArtistName) {
            nextData.searchText = normalizeSearchText(`${nextTitle} ${nextArtistName}`);
          }
          if (metadata.hasGenreId) nextData.genreId = metadata.genreId;
          if (metadata.hasLyrics) {
            nextData.lyrics = existing.trackType === 'podcast' ? null : metadata.lyrics;
          }
          if (metadata.hasDescription) nextData.description = metadata.description;

          if (processedCover) {
            const publishedCover = await storage.publishCover(op, processedCover.outputPath, processedCover.ext);
            publishedPaths.push(publishedCover);
            nextData.coverImagePath = publishedCover;
          } else if (resetCover) {
            nextData.coverImagePath = null;
          }

          return tracks.update(tx, existing.id, nextData);
        });
      } catch (error) {
        await handlePublishError(error, publishedPaths);
        throw error;
      }

      const creatorProfile = getCreatorProfile ? await getCreatorProfile(updated.creatorId) : null;
      return formatTrackDetail(updated, creatorProfile?.channelName ?? null);
    },

    async deleteTrack({ userId, trackId }) {
      await withTransaction(async (tx) => {
        await acquirePlaylistVisibilityLock(tx, 'exclusive');

        const user = await userAccess.lockAccountById(tx, userId);
        if (!isActiveVerified(user)) throw unauthenticated();
        if (!ALLOWED_UPLOAD_ROLES.has(user.role)) {
          throw forbidden('Bạn không có quyền gỡ tác phẩm.');
        }

        const existing = await tracks.lockById(tx, trackId);
        if (!existing) throw notFound();
        if (user.role !== 'admin' && existing.creatorId !== user.id) {
          throw notFound();
        }

        if (existing.deletedAt !== null) return;

        const now = await databaseNow(tx);
        await tracks.markDeleted(tx, existing.id, now);
        if (syncTrackVisibility) {
          await syncTrackVisibility(tx, { trackId: existing.id, becameVisible: false });
        }
      });
    },

    async listGenres() {
      const genres = await tracks.listGenres();
      return genres.map(formatGenre);
    },

    async getGenreBySlug({ slug, sort, page, limit }) {
      const genre = await tracks.findGenreBySlug(slug);
      if (!genre) {
        throw notFound('Không tìm thấy thể loại yêu cầu.');
      }
      const pageResult = await tracks.listPublic({
        genreId: genre.id,
        sort,
        page,
        limit,
      });
      const items = await attachCreatorChannels(pageResult.items);
      return {
        data: {
          genre: formatGenre(genre),
          tracks: items,
        },
        pagination: {
          page,
          limit,
          total: pageResult.total,
        },
      };
    },

    async listPublicTracks({ searchTerms, genreId, type, sort, page, limit }) {
      const pageResult = await tracks.listPublic({
        searchTerms,
        genreId,
        type,
        sort,
        page,
        limit,
      });
      const items = await attachCreatorChannels(pageResult.items);
      return {
        data: items,
        pagination: {
          page,
          limit,
          total: pageResult.total,
        },
      };
    },

    async listTrendingTracks({ type, limit }) {
      const { music, podcasts } = await tracks.listTrending({ type, limit });
      const combined = [...music, ...podcasts];
      const creatorIds = combined.map((record) => record.creatorId);
      const profiles = creatorIds.length > 0 && getCreatorProfiles
        ? await getCreatorProfiles(creatorIds)
        : new Map();
      const mapItems = (items) => items.map((record) =>
        formatTrackSummary(record, profiles.get(record.creatorId)?.channelName ?? null),
      );
      return {
        music: mapItems(music),
        podcasts: mapItems(podcasts),
      };
    },

    async getPublicTrackById(trackId) {
      const record = await tracks.findPublicById(trackId);
      if (!record) {
        throw notFound();
      }
      const creatorProfile = getCreatorProfile ? await getCreatorProfile(record.creatorId) : null;
      return formatTrackDetail(record, creatorProfile?.channelName ?? null);
    },

    async recordPlay({ trackId, userId = null, guestId = null }) {
      return withTransaction(async (tx) => {
        const snapshot = await tracks.findCreatorIdById(tx, trackId);
        if (!snapshot) throw notFound();

        const owner = await userAccess.lockAccountById(tx, snapshot.creatorId);
        if (!owner || owner.deletedAt !== null) throw notFound();

        const track = await tracks.lockById(tx, trackId);
        if (!track || track.deletedAt !== null) throw notFound();

        const now = await databaseNow(tx);
        const counted = await tracks.upsertListenCooldown(tx, {
          trackId: track.id,
          userId,
          guestId,
          now,
        });
        if (!counted) {
          return { counted: false, playCount: track.playCount };
        }

        const playCount = await tracks.incrementPlayCount(tx, track.id);
        return { counted: true, playCount };
      });
    },

    async listAdminTracks({ status, type, searchTerms, page, limit }) {
      const pageResult = await tracks.listAdmin({
        status,
        type,
        searchTerms,
        page,
        limit,
      });
      const creatorIds = pageResult.items.map((record) => record.creatorId);
      const profiles = creatorIds.length > 0 && getCreatorProfiles
        ? await getCreatorProfiles(creatorIds)
        : new Map();
      return {
        data: pageResult.items.map((record) =>
          formatAdminTrack(record, profiles.get(record.creatorId)?.channelName ?? null),
        ),
        pagination: {
          page,
          limit,
          total: pageResult.total,
        },
      };
    },

    async deleteAdminTrack({ adminUserId, trackId }) {
      await withTransaction(async (tx) => {
        await acquirePlaylistVisibilityLock(tx, 'exclusive');

        const snapshot = await tracks.findCreatorIdById(tx, trackId);
        const lockIds = snapshot ? [adminUserId, snapshot.creatorId] : [adminUserId];
        const lockedUsers = await userAccess.lockAccountsByIds(tx, lockIds);

        const admin = lockedUsers.get(adminUserId);
        if (!isActiveVerified(admin)) throw unauthenticated();
        if (admin.role !== 'admin') {
          throw forbidden('Bạn không có quyền gỡ tác phẩm.');
        }

        if (!snapshot) throw notFound();

        const existing = await tracks.lockById(tx, trackId);
        if (!existing) throw notFound();
        if (existing.deletedAt !== null) return;

        const owner = lockedUsers.get(existing.creatorId);
        const now = await databaseNow(tx);
        await tracks.markDeleted(tx, existing.id, now);
        if (owner && owner.deletedAt === null && syncTrackVisibility) {
          await syncTrackVisibility(tx, { trackId: existing.id, becameVisible: false });
        }
      });
    },

    async listMyUploads({ userId, type, page, limit }) {
      const [pageResult, creatorProfile] = await Promise.all([
        tracks.listByCreator({ creatorId: userId, type, page, limit }),
        getCreatorProfile ? getCreatorProfile(userId) : Promise.resolve(null),
      ]);
      const channelName = creatorProfile?.channelName ?? null;
      return {
        data: pageResult.items.map((item) => formatTrackSummary(item, channelName)),
        pagination: {
          page,
          limit,
          total: pageResult.total,
        },
      };
    },

    async openPlayableAudio(trackId) {
      const playable = await tracks.findPlayableAudioById(trackId);
      if (!playable) {
        throw new TrackError('TRACK_NOT_AVAILABLE', 'Tác phẩm không tồn tại hoặc không khả dụng.');
      }

      const filePath = storage.resolveAudioPath(playable.audioFilePath);
      if (!filePath) {
        console.error(`Invalid stored audio path for track ${trackId}.`);
        throw new TrackError('MEDIA_UNAVAILABLE', 'Tệp âm thanh tạm thời không khả dụng.');
      }

      let fileHandle;
      try {
        fileHandle = await open(filePath, 'r');
        const info = await fileHandle.stat();
        if (!info.isFile() || info.size <= 0) {
          await fileHandle.close();
          console.error(`Unreadable audio file for track ${trackId}.`);
          throw new TrackError('MEDIA_UNAVAILABLE', 'Tệp âm thanh tạm thời không khả dụng.');
        }
        return { fileHandle, size: info.size };
      } catch (error) {
        if (fileHandle) {
          await fileHandle.close().catch(() => {});
        }
        if (error instanceof TrackError) throw error;
        console.error(`Failed to open audio file for track ${trackId}.`);
        throw new TrackError('MEDIA_UNAVAILABLE', 'Tệp âm thanh tạm thời không khả dụng.');
      }
    },
  };
}
