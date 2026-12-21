import React, { useMemo, useState } from 'react';
import { FolderHeart } from 'lucide-react';
import { DEFAULT_PLAYLIST_COVER_PATH } from '../../api/services/playlists';
import { DEFAULT_COVER_PATH } from '../../api/services/tracks';

const GRADIENT_PALETTES = [
  'from-emerald-500 via-teal-600 to-cyan-900',
  'from-violet-500 via-purple-600 to-indigo-950',
  'from-sky-500 via-blue-600 to-slate-900',
  'from-amber-400 via-orange-600 to-rose-950',
  'from-fuchsia-500 via-pink-600 to-purple-950',
  'from-teal-400 via-emerald-600 to-slate-900',
];

function normalizeCoverUrl(track) {
  if (typeof track === 'string') return track.trim();
  if (!track || typeof track !== 'object') return '';
  return (track.cover_image_path || track.coverImagePath || '').trim();
}

export function extractPlaylistCoverImages(tracks) {
  if (!Array.isArray(tracks) || tracks.length === 0) return [];
  const seen = new Set();
  const result = [];
  for (const track of tracks) {
    const url = normalizeCoverUrl(track);
    if (!url || url === DEFAULT_COVER_PATH || seen.has(url)) continue;
    seen.add(url);
    result.push(url);
    if (result.length >= 4) break;
  }
  return result;
}

function getGradientClass(playlistId) {
  const numericId = Number(playlistId);
  const index = Number.isFinite(numericId) ? Math.abs(Math.trunc(numericId)) : 0;
  return GRADIENT_PALETTES[index % GRADIENT_PALETTES.length];
}

export const PlaylistCover = ({
  playlist,
  coverImages = [],
  className = 'w-36 h-36 rounded-2xl',
  iconClassName = 'w-12 h-12',
}) => {
  const [failedUrls, setFailedUrls] = useState(() => new Set());

  const customCover = playlist?.coverImagePath && playlist.coverImagePath !== DEFAULT_PLAYLIST_COVER_PATH
    ? playlist.coverImagePath
    : '';

  const markFailed = (url) => {
    setFailedUrls((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  };

  const validCovers = useMemo(
    () => (Array.isArray(coverImages) ? coverImages.filter((url) => url && !failedUrls.has(url)) : []),
    [coverImages, failedUrls],
  );

  const alt = playlist?.title || 'Playlist';

  if (customCover && !failedUrls.has(customCover)) {
    return (
      <img
        src={customCover}
        alt={alt}
        onError={() => markFailed(customCover)}
        className={`${className} object-cover flex-shrink-0`}
      />
    );
  }

  if (validCovers.length >= 4) {
    return (
      <div
        aria-label={alt}
        className={`${className} grid grid-cols-2 grid-rows-2 gap-[1px] bg-black/50 overflow-hidden flex-shrink-0`}
      >
        {validCovers.slice(0, 4).map((url) => (
          <img
            key={url}
            src={url}
            alt=""
            onError={() => markFailed(url)}
            className="w-full h-full object-cover"
          />
        ))}
      </div>
    );
  }

  if (validCovers.length >= 1) {
    const firstUrl = validCovers[0];
    return (
      <img
        src={firstUrl}
        alt={alt}
        onError={() => markFailed(firstUrl)}
        className={`${className} object-cover flex-shrink-0`}
      />
    );
  }

  return (
    <div
      aria-label={alt}
      className={`${className} bg-gradient-to-br ${getGradientClass(playlist?.id)} flex items-center justify-center flex-shrink-0`}
    >
      <FolderHeart className={`${iconClassName} text-white/90`} />
    </div>
  );
};
