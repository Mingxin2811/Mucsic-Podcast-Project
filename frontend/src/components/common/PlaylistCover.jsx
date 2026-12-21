import React, { useMemo, useState } from 'react';
import { FolderHeart } from 'lucide-react';
import { DEFAULT_PLAYLIST_COVER_PATH } from '../../api/services/playlists';
import { DEFAULT_COVER_PATH } from '../../api/services/tracks';

const SOLID_PALETTES = [
  'bg-[#163029] border border-[#244a3f]',
  'bg-[#231c36] border border-[#362b52]',
  'bg-[#172638] border border-[#243a54]',
  'bg-[#30231b] border border-[#4a3629]',
  'bg-[#2e1b2d] border border-[#472a45]',
  'bg-[#1a2b2e] border border-[#284247]',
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

function getSolidColorClass(playlistId) {
  const numericId = Number(playlistId);
  const index = Number.isFinite(numericId) ? Math.abs(Math.trunc(numericId)) : 0;
  return SOLID_PALETTES[index % SOLID_PALETTES.length];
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
      className={`${className} ${getSolidColorClass(playlist?.id)} flex items-center justify-center flex-shrink-0`}
    >
      <FolderHeart className={`${iconClassName} text-white/90`} />
    </div>
  );
};
