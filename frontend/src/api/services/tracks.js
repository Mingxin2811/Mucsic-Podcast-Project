import { requestJson } from './auth';

export const DEFAULT_COVER_PATH = '/uploads/images/default-cover.png';

export async function fetchGenres() {
  return requestJson('/api/genres', {
    method: 'GET',
    cache: 'no-store',
  });
}

export function buildMyUploadsPath({ type, page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (type === 'music' || type === 'podcast') {
    params.set('type', type);
  }
  return `/api/tracks/my-uploads?${params.toString()}`;
}

export async function fetchMyUploads(authorizedFetch, { type, page = 1, limit = 20 } = {}) {
  return authorizedFetch(buildMyUploadsPath({ type, page, limit }), {
    method: 'GET',
    cache: 'no-store',
  });
}

export async function uploadTrack(authorizedFetch, formData) {
  return authorizedFetch('/api/tracks', {
    method: 'POST',
    body: formData,
  });
}

export function normalizeApiTrack(track) {
  if (!track) return null;

  const genreId = track.genre?.id ?? track.genre_id ?? null;
  const genreName = track.genre?.name ?? track.genre_name ?? '';
  const genreSlug = track.genre?.slug ?? track.genre_slug ?? '';
  const creatorId = track.creator?.id ?? track.creator_id ?? null;
  const creatorName =
    track.creator?.channelName ||
    track.creator?.username ||
    track.creator_name ||
    track.artistName ||
    track.artist_name ||
    '';

  return {
    ...track,
    artist_name: track.artistName ?? track.artist_name ?? '',
    cover_image_path: track.coverImagePath ?? track.cover_image_path ?? DEFAULT_COVER_PATH,
    track_type: track.trackType ?? track.track_type ?? 'music',
    genre_id: genreId,
    genre_name: genreName,
    genre_slug: genreSlug,
    play_count: track.playCount ?? track.play_count ?? 0,
    audio_file_path: track.audioUrl ?? track.audio_file_path ?? '',
    creator_id: creatorId,
    creator_name: creatorName,
    created_at: track.createdAt ?? track.created_at ?? null,
    deleted_at: track.deletedAt ?? track.deleted_at ?? null,
  };
}
