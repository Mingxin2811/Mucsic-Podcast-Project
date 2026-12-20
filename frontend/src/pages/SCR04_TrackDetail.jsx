import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Play, Pause, Heart, Plus, Clock,
  Disc, Mic, ChevronLeft, RefreshCw, Loader2,
} from 'lucide-react';
import { useAudioPlayer } from '../contexts/AudioPlayerContext';
import { useMusic } from '../contexts/MusicContext';
import { useAuth } from '../contexts/AuthContext';
import { fetchTrackDetail, fetchTracks, normalizeApiTrack } from '../api/services/tracks';
import { ROUTES, buildPath } from '../router/routes';
import {
  normalizePlainText,
  parseSyncedLyrics,
  findActiveLyricIndex,
  parseShowNotesSegments,
} from '../utils/lyricsParser';

function parsePositiveTrackId(rawId) {
  if (typeof rawId === 'number') {
    return Number.isSafeInteger(rawId) && rawId > 0 ? rawId : null;
  }
  if (typeof rawId === 'string' && /^[1-9]\d*$/.test(rawId)) {
    const parsed = Number(rawId);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

export const SCR04_TrackDetail = ({ trackId }) => {
  const navigate = useNavigate();
  const { currentTrack, isPlaying, currentTime, togglePlay, playTrack, seek, formatTime } = useAudioPlayer();
  const { isFavorite, toggleFavorite } = useMusic();
  const { openModal, currentUser } = useAuth();
  const [track, setTrack] = useState(null);
  const [relatedTracks, setRelatedTracks] = useState([]);
  const [isLoadingRelated, setIsLoadingRelated] = useState(false);
  const [relatedError, setRelatedError] = useState('');
  const [relatedRetryKey, setRelatedRetryKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const activeLyricRef = useRef(null);

  const numericTrackId = parsePositiveTrackId(trackId);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setIsLoading(true);
    setError('');
    setTrack(null);
    setRelatedTracks([]);
    setRelatedError('');
    setIsLoadingRelated(false);

    if (!numericTrackId) {
      setError('Mã tác phẩm không hợp lệ.');
      setIsLoading(false);
      return () => {
        active = false;
        controller.abort();
      };
    }

    (async () => {
      const result = await fetchTrackDetail(numericTrackId, { signal: controller.signal });
      if (!active || controller.signal.aborted) return;

      if (!result.ok || !result.data) {
        setError(
          result.status === 404
            ? 'Tác phẩm không tồn tại hoặc đã bị gỡ.'
            : result.status === 0
              ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
              : result.error?.message || 'Không thể tải thông tin tác phẩm.',
        );
        setIsLoading(false);
        return;
      }

      const normalized = normalizeApiTrack(result.data);
      if (!normalized || normalized.id !== numericTrackId) {
        setError('Dữ liệu tác phẩm không khớp. Vui lòng thử lại.');
        setIsLoading(false);
        return;
      }

      setTrack(normalized);
      setIsLoading(false);
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [numericTrackId, retryKey]);

  const currentTrackDetailId = track?.id ?? null;
  const currentGenreId = track?.genre_id ?? null;

  useEffect(() => {
    if (!currentTrackDetailId || !currentGenreId) {
      setRelatedTracks([]);
      setRelatedError('');
      setIsLoadingRelated(false);
      return undefined;
    }

    let active = true;
    const controller = new AbortController();
    setIsLoadingRelated(true);
    setRelatedError('');

    (async () => {
      const relatedResult = await fetchTracks({
        genreId: currentGenreId,
        sort: 'trending',
        page: 1,
        limit: 5,
        signal: controller.signal,
      });
      if (!active || controller.signal.aborted) return;

      if (relatedResult.ok && Array.isArray(relatedResult.data)) {
        setRelatedTracks(
          relatedResult.data
            .map(normalizeApiTrack)
            .filter((item) => item && item.id !== currentTrackDetailId)
            .slice(0, 4),
        );
      } else {
        setRelatedTracks([]);
        setRelatedError(
          relatedResult.status === 0
            ? 'Không kết nối được máy chủ để tải gợi ý.'
            : relatedResult.error?.message || 'Không thể tải tác phẩm liên quan.',
        );
      }
      setIsLoadingRelated(false);
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [currentTrackDetailId, currentGenreId, relatedRetryKey]);

  const isPodcast = track?.track_type === 'podcast';
  const lyricsText = useMemo(() => normalizePlainText(track?.lyrics), [track?.lyrics]);
  const descriptionText = useMemo(() => normalizePlainText(track?.description), [track?.description]);
  const parsedLyrics = useMemo(
    () => (isPodcast ? { hasSynced: false, lines: [] } : parseSyncedLyrics(lyricsText)),
    [isPodcast, lyricsText],
  );
  const parsedShowNotes = useMemo(
    () => (isPodcast ? parseShowNotesSegments(descriptionText) : { hasTimestamps: false, lines: [] }),
    [isPodcast, descriptionText],
  );

  const isCurrentTrackLoaded = Boolean(track && currentTrack?.id === track.id);
  const activeLyricIndex = useMemo(
    () => (isCurrentTrackLoaded && parsedLyrics.hasSynced ? findActiveLyricIndex(parsedLyrics.lines, currentTime) : -1),
    [isCurrentTrackLoaded, parsedLyrics, currentTime],
  );

  useEffect(() => {
    if (activeLyricIndex < 0 || !activeLyricRef.current) return;
    activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [activeLyricIndex]);

  if (isLoading) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-sm text-gray-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
        <span>Đang tải thông tin tác phẩm...</span>
      </div>
    );
  }

  if (error || !track) {
    return (
      <div className="space-y-6 pb-16">
        <div className="flex items-center gap-2 text-xs text-gray-400">
          <button
            onClick={() => navigate(ROUTES.HOME)}
            className="flex items-center gap-1 hover:text-white transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Quay lại Khám phá</span>
          </button>
        </div>
        <div className="py-16 text-center space-y-4 max-w-md mx-auto">
          <Disc className="w-14 h-14 text-gray-600 mx-auto" />
          <p className="text-sm text-rose-300">{error || 'Không thể tải tác phẩm.'}</p>
          <div className="flex items-center justify-center gap-2">
            {numericTrackId && (
              <button
                type="button"
                onClick={() => setRetryKey((key) => key + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#242938] hover:bg-[#30384a] text-xs text-white"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Thử lại
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate(ROUTES.HOME)}
              className="px-4 py-2 rounded-xl bg-[#181c26] hover:bg-[#222838] border border-[#2a3142] text-xs text-gray-300"
            >
              Về trang chủ
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isCurrentPlaying = isCurrentTrackLoaded && isPlaying;
  const playbackQueue = [track, ...relatedTracks];
  const displayPlayCount =
    isCurrentTrackLoaded && typeof currentTrack.play_count === 'number'
      ? currentTrack.play_count
      : (track.play_count ?? 0);

  const handleSeekTo = (rawSeconds) => {
    if (!Number.isFinite(rawSeconds) || rawSeconds < 0) return;
    const clamped =
      Number.isFinite(track.duration) && track.duration > 0
        ? Math.min(rawSeconds, track.duration)
        : rawSeconds;

    if (isCurrentTrackLoaded) {
      seek(clamped);
    } else {
      playTrack(track, playbackQueue, { startTime: clamped });
    }
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Back button */}
      <div className="flex items-center gap-2 text-xs text-gray-400">
        <button
          onClick={() => navigate(ROUTES.HOME)}
          className="flex items-center gap-1 hover:text-white transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Quay lại Khám phá</span>
        </button>
        <span>/</span>
        <span className="text-gray-300">Không gian thưởng thức</span>
      </div>

      {/* Main Track Banner */}
      <div className="flex flex-col md:flex-row items-start md:items-end gap-6 bg-[#151822] border border-[#242938] rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        {/* Background ambient glow */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#2fd17b]/10 rounded-full filter blur-3xl pointer-events-none" />

        {/* 1:1 Cover Artwork */}
        <div className="relative w-48 h-48 sm:w-56 sm:h-56 rounded-2xl overflow-hidden shadow-2xl border border-[#2b3245] flex-shrink-0 group">
          <img
            src={track.cover_image_path}
            alt={track.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
          {isCurrentPlaying && (
            <div className="absolute top-3 right-3 bg-black/70 backdrop-blur-md px-2.5 py-1 rounded-full flex items-center gap-1.5 border border-[#2fd17b]/40">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2fd17b] animate-ping" />
              <span className="text-[10px] text-[#2fd17b] font-bold">Đang phát</span>
            </div>
          )}
        </div>

        {/* Info Column */}
        <div className="flex-1 space-y-3 z-10">
          <div className="flex items-center gap-2">
            <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border
              ${isPodcast
                ? 'bg-purple-950/80 text-purple-300 border-purple-500/30'
                : 'bg-[#142e22] text-[#2fd17b] border-[#2fd17b]/30'}`}
            >
              {isPodcast ? 'TẬP PODCAST' : 'BÀI HÁT CHÍNH THỨC'}
            </span>
            {track.genre_slug ? (
              <button
                type="button"
                onClick={() => navigate(buildPath(ROUTES.GENRE_DETAIL, { slug: track.genre_slug }))}
                className="text-xs text-gray-400 bg-[#1c212e] hover:bg-[#252c3e] px-2.5 py-0.5 rounded-full transition-colors"
              >
                {track.genre_name}
              </button>
            ) : (
              <span className="text-xs text-gray-400 bg-[#1c212e] px-2.5 py-0.5 rounded-full">
                {track.genre_name || 'Khác'}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
            {track.title}
          </h1>

          <div className="flex flex-wrap items-center gap-4 text-xs text-gray-300 pt-1">
            <span className="font-semibold text-white">{track.artist_name}</span>
            <span>•</span>
            <span className="flex items-center gap-1 text-gray-400">
              <Clock className="w-3.5 h-3.5" /> {formatTime(track.duration)}
            </span>
            <span>•</span>
            <span className="text-gray-400 font-mono">
              {displayPlayCount.toLocaleString('vi-VN')} lượt nghe
            </span>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-3">
            <button
              onClick={() => {
                if (isCurrentTrackLoaded) {
                  togglePlay();
                } else {
                  playTrack(track, playbackQueue);
                }
              }}
              className="flex items-center gap-2.5 px-6 py-3 rounded-2xl bg-[#2fd17b] hover:bg-[#28b86c] text-black font-extrabold text-sm shadow-brand-glow transition-all hover:scale-105 active:scale-95"
            >
              {isCurrentPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-black" />
                  <span>Tạm dừng</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-black ml-0.5" />
                  <span>Phát ngay</span>
                </>
              )}
            </button>

            <button
              onClick={() => openModal('add-to-playlist', track)}
              className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-[#1f2433] hover:bg-[#272d40] border border-[#2c3347] text-white font-semibold text-xs transition-colors"
            >
              <Plus className="w-4 h-4 text-[#2fd17b]" />
              <span>Thêm vào Playlist [+]</span>
            </button>

            <button
              onClick={() => (currentUser ? toggleFavorite(track.id) : openModal('login'))}
              className={`p-3 rounded-2xl border transition-colors
                ${isFavorite(track.id)
                  ? 'bg-rose-950/40 border-rose-500/40 text-rose-400'
                  : 'bg-[#1f2433] border-[#2c3347] text-gray-400 hover:text-white'}`}
              title="Yêu thích"
            >
              <Heart className={`w-4 h-4 ${isFavorite(track.id) ? 'fill-rose-500 text-rose-500' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Two Columns: Lyrics/Show notes on Left, Recommendations on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Lyrics or Show notes Container */}
        <div className="lg:col-span-2 bg-[#141720] border border-[#212634] rounded-3xl p-6 sm:p-8 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#1f2433] mb-6">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              {isPodcast ? <Mic className="w-5 h-5 text-purple-400" /> : <Disc className="w-5 h-5 text-[#2fd17b]" />}
              <span>
                {isPodcast
                  ? (parsedShowNotes.hasTimestamps ? 'Tóm Tắt & Mốc Thời Gian (Show Notes)' : 'Tóm Tắt & Ghi Chú (Show Notes)')
                  : (parsedLyrics.hasSynced ? 'Lời Bài Hát Đồng Bộ (Lyrics)' : 'Lời Bài Hát (Lyrics)')}
              </span>
            </h3>
            <span className="text-xs text-gray-500 font-mono">
              {isPodcast
                ? (parsedShowNotes.hasTimestamps ? 'Nhấn mốc thời gian để tua' : 'Bản quyền SOUNDWAVE Media')
                : (parsedLyrics.hasSynced ? 'Nhấn dòng lời để tua' : 'Bản quyền SOUNDWAVE Media')}
            </span>
          </div>

          {isPodcast ? (
            parsedShowNotes.hasTimestamps ? (
              <div className="space-y-3">
                {parsedShowNotes.lines.map((line) => {
                  if (line.segments.length === 0) {
                    return <div key={line.key} className="h-2" />;
                  }
                  const hasLineTimestamp = line.segments.some((seg) => seg.type === 'timestamp');
                  return (
                    <div
                      key={line.key}
                      className={`text-sm sm:text-base text-gray-200 leading-relaxed break-words ${hasLineTimestamp ? 'flex flex-wrap items-center gap-x-2 gap-y-1' : 'whitespace-pre-wrap'}`}
                    >
                      {line.segments.map((seg, segIdx) => {
                        if (seg.type === 'timestamp') {
                          return (
                            <button
                              key={`${line.key}-ts-${segIdx}`}
                              type="button"
                              onClick={() => handleSeekTo(seg.seconds)}
                              title={`Tua đến ${seg.label}`}
                              aria-label={`Tua đến mốc ${seg.label}`}
                              className="inline-flex items-center gap-1 font-mono text-xs font-bold text-purple-300 bg-purple-950/90 hover:bg-purple-900 px-2.5 py-0.5 rounded-lg border border-purple-500/40 hover:border-purple-400 transition-colors cursor-pointer flex-shrink-0"
                            >
                              <Play className="w-2.5 h-2.5 fill-current" />
                              <span>{seg.label}</span>
                            </button>
                          );
                        }
                        return (
                          <span key={`${line.key}-txt-${segIdx}`} className="whitespace-pre-wrap">
                            {seg.value}
                          </span>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            ) : descriptionText ? (
              <div className="text-sm sm:text-base text-gray-200 leading-relaxed whitespace-pre-wrap break-words">
                {descriptionText}
              </div>
            ) : (
              <div className="py-12 text-center text-gray-500 text-xs italic">
                Chưa có thông tin show notes cho tập podcast này.
              </div>
            )
          ) : (
            parsedLyrics.hasSynced ? (
              <div className="space-y-2 max-h-[32rem] overflow-y-auto pr-2">
                {parsedLyrics.lines.map((line, index) => {
                  const isActive = index === activeLyricIndex;
                  const isPast = activeLyricIndex >= 0 && index < activeLyricIndex;
                  return (
                    <button
                      key={line.key}
                      ref={isActive ? activeLyricRef : null}
                      type="button"
                      onClick={() => handleSeekTo(line.time)}
                      aria-label={`Tua đến ${line.label}: ${line.text || 'nhạc dạo'}`}
                      className={`w-full text-left flex items-start gap-3 px-3 py-2 rounded-xl transition-colors cursor-pointer
                        ${isActive
                          ? 'bg-[#142e22] border border-[#2fd17b]/40 text-[#2fd17b]'
                          : isPast
                            ? 'text-gray-400 hover:bg-[#1a1f2c] hover:text-gray-200 border border-transparent'
                            : 'text-gray-200 hover:bg-[#1a1f2c] hover:text-white border border-transparent'}`}
                    >
                      <span className={`font-mono text-[11px] pt-1 flex-shrink-0 ${isActive ? 'text-[#2fd17b] font-bold' : 'text-gray-500'}`}>
                        {line.label}
                      </span>
                      <span className={`text-base sm:text-lg leading-relaxed break-words ${isActive ? 'font-bold' : 'font-medium'}`}>
                        {line.text || '♪'}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : lyricsText ? (
              <div className="text-base sm:text-lg font-medium text-gray-200 leading-relaxed whitespace-pre-wrap break-words">
                {lyricsText}
              </div>
            ) : (
              <div className="py-12 text-center text-gray-500 text-xs italic">
                Lời bài hát chưa được cập nhật cho tác phẩm này.
              </div>
            )
          )}
        </div>

        {/* Right Column: Recommendations */}
        <div className="space-y-4">
          <div className="bg-[#141720] border border-[#212634] rounded-3xl p-6 shadow-md">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4">
              Gợi Ý Cùng Thể Loại
            </h3>

            {isLoadingRelated ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-gray-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2fd17b]" />
                <span>Đang tải gợi ý...</span>
              </div>
            ) : relatedError ? (
              <div className="py-4 space-y-2 text-center">
                <p className="text-xs text-rose-300">{relatedError}</p>
                <button
                  type="button"
                  onClick={() => setRelatedRetryKey((key) => key + 1)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#242938] hover:bg-[#30384a] text-xs text-white"
                >
                  <RefreshCw className="w-3 h-3" /> Thử lại
                </button>
              </div>
            ) : relatedTracks.length === 0 ? (
              <p className="text-xs text-gray-500">Chưa có gợi ý nào khác.</p>
            ) : (
              <div className="space-y-3">
                {relatedTracks.map((relTrack) => (
                  <div
                    key={relTrack.id}
                    onClick={() => navigate(buildPath(ROUTES.TRACK_DETAIL, { id: relTrack.id }))}
                    className="flex items-center gap-3 p-2 rounded-xl hover:bg-[#1a1f2c] cursor-pointer group transition-colors"
                  >
                    <img
                      src={relTrack.cover_image_path}
                      alt={relTrack.title}
                      className="w-12 h-12 rounded-xl object-cover flex-shrink-0"
                    />
                    <div className="overflow-hidden flex-1">
                      <p className="text-xs font-bold text-white group-hover:text-[#2fd17b] truncate transition-colors">
                        {relTrack.title}
                      </p>
                      <p className="text-[11px] text-gray-400 truncate mt-0.5">{relTrack.artist_name}</p>
                      <p className="text-[10px] text-gray-500 font-mono mt-0.5">{formatTime(relTrack.duration)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
