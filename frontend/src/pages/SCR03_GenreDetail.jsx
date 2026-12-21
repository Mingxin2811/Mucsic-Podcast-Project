import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Shuffle,
  Heart,
  Plus,
  Disc,
  Loader2,
  RefreshCw,
  Music2,
  Mic,
  ArrowUpDown,
} from 'lucide-react';
import { useAudioPlayer } from '../contexts/AudioPlayerContext';
import { useMusic } from '../contexts/MusicContext';
import { useAuth } from '../contexts/AuthContext';
import {
  DEFAULT_COVER_PATH,
  fetchGenreDetail,
  normalizeApiTrack,
} from '../api/services/tracks';
import { ROUTES, buildPath } from '../router/routes';
import { SoundwaveBars } from '../components/common/SoundwaveOverlay';

const PAGE_SIZE = 10;

const SORT_OPTIONS = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'trending', label: 'Thịnh hành' },
];

export const SCR03_GenreDetail = ({ genreSlug }) => {
  const navigate = useNavigate();
  const { currentTrack, isPlaying, playTrack, togglePlay, formatTime } = useAudioPlayer();
  const { genres, isFavorite, toggleFavorite } = useMusic();
  const { openModal, currentUser } = useAuth();

  const [queryState, setQueryState] = useState({
    slug: genreSlug,
    page: 1,
    sort: 'newest',
  });
  const [loadedSlug, setLoadedSlug] = useState('');
  const [genre, setGenre] = useState(null);
  const [tracks, setTracks] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [errorState, setErrorState] = useState(null); // { status, message }
  const [retryKey, setRetryKey] = useState(0);

  const page = queryState.slug === genreSlug ? queryState.page : 1;
  const sort = queryState.slug === genreSlug ? queryState.sort : 'newest';

  useEffect(() => {
    if (!genreSlug) {
      setGenre(null);
      setTracks([]);
      setPagination({ page: 1, limit: PAGE_SIZE, total: 0 });
      setErrorState({ status: 400, message: 'Đường dẫn thể loại không hợp lệ.' });
      setIsLoading(false);
      return undefined;
    }

    let active = true;
    const controller = new AbortController();
    setIsLoading(true);
    setErrorState(null);

    if (loadedSlug !== genreSlug) {
      setGenre(null);
      setTracks([]);
      setPagination({ page: 1, limit: PAGE_SIZE, total: 0 });
    }

    fetchGenreDetail(genreSlug, {
      page,
      limit: PAGE_SIZE,
      sort,
      signal: controller.signal,
    }).then((result) => {
      if (!active || controller.signal.aborted) return;

      if (result.ok && result.data?.genre && Array.isArray(result.data.tracks)) {
        setLoadedSlug(genreSlug);
        setGenre(result.data.genre);
        setTracks(result.data.tracks.map(normalizeApiTrack));
        setPagination(
          result.pagination || {
            page,
            limit: PAGE_SIZE,
            total: result.data.tracks.length,
          },
        );
        setErrorState(null);
      } else {
        let message = 'Không thể tải thông tin thể loại. Vui lòng thử lại.';
        if (result.status === 400) {
          message = 'Đường dẫn thể loại không hợp lệ.';
        } else if (result.status === 404) {
          message = 'Thể loại này không tồn tại hoặc đã bị thay đổi đường dẫn.';
        } else if (result.status === 0) {
          message = 'Không kết nối được máy chủ. Vui lòng thử lại.';
        } else if (result.error?.message) {
          message = result.error.message;
        }
        setErrorState({ status: result.status, message });
        setTracks([]);
      }
      setIsLoading(false);
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [genreSlug, page, sort, retryKey]);

  const effectiveLimit = pagination.limit || PAGE_SIZE;
  const pageCount = Math.max(1, Math.ceil((pagination.total || 0) / effectiveLimit));
  const resultRange = useMemo(() => {
    if (!pagination.total) return '0 tác phẩm';
    const first = (pagination.page - 1) * effectiveLimit + 1;
    const last = Math.min(first + tracks.length - 1, pagination.total);
    return `${first}–${last} / ${pagination.total} tác phẩm`;
  }, [pagination, effectiveLimit, tracks.length]);

  const handleSortChange = (nextSort) => {
    if (nextSort === sort) return;
    setQueryState({ slug: genreSlug, page: 1, sort: nextSort });
  };

  const handlePageChange = (nextPage) => {
    setQueryState({ slug: genreSlug, page: nextPage, sort });
  };

  const handlePlayAll = (shuffle = false) => {
    if (!tracks.length) return;
    const list = [...tracks];
    if (shuffle) list.sort(() => Math.random() - 0.5);
    playTrack(list[0], list);
  };

  const otherGenres = genres.filter((g) => g.slug !== genreSlug);

  if (isLoading && !genre) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-sm text-gray-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
        <span>Đang tải thông tin thể loại...</span>
      </div>
    );
  }

  if (!genre && errorState) {
    const isClientRouteError = errorState.status === 400 || errorState.status === 404;
    const heading =
      errorState.status === 400
        ? 'Đường dẫn thể loại không hợp lệ'
        : errorState.status === 404
          ? 'Không tìm thấy thể loại'
          : 'Không thể tải thể loại';

    return (
      <div className="space-y-8 pb-12">
        <div className="py-16 text-center space-y-4 max-w-md mx-auto">
          <Disc className="w-14 h-14 text-gray-600 mx-auto" />
          <h2 className="text-xl font-bold text-white">{heading}</h2>
          <p className={`text-xs ${isClientRouteError ? 'text-gray-400' : 'text-rose-300'}`}>
            {errorState.message}
          </p>
          <div className="flex items-center justify-center gap-3 pt-1">
            {!isClientRouteError && (
              <button
                type="button"
                onClick={() => setRetryKey((key) => key + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#242938] hover:bg-[#30384a] text-xs font-semibold text-white transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Thử lại</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate(ROUTES.HOME)}
              className="px-5 py-2.5 rounded-xl bg-[#2fd17b] hover:bg-[#28b86c] text-black font-extrabold text-xs transition-colors"
            >
              Quay lại Trang chủ
            </button>
          </div>
        </div>

        {otherGenres.length > 0 && (
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">
              Khám phá các thể loại hiện có
            </p>
            <div className="flex flex-wrap gap-2">
              {otherGenres.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => navigate(buildPath(ROUTES.GENRE_DETAIL, { slug: g.slug }))}
                  className="px-3.5 py-1.5 rounded-xl bg-[#181c26] hover:bg-[#202534] border border-[#252b3b] text-xs text-gray-300 hover:text-white transition-colors"
                >
                  {g.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!genre) return null;

  return (
    <div className="space-y-6 pb-12">
      {/* Breadcrumb & Back Navigation */}
      <div className="flex items-center gap-3 text-xs text-gray-400">
        <button
          type="button"
          onClick={() => navigate(ROUTES.HOME)}
          className="flex items-center gap-1.5 hover:text-white transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Quay lại Trang chủ</span>
        </button>
        <span>/</span>
        <span className="text-gray-300">Thể loại</span>
        <span>/</span>
        <span className="text-[#2fd17b] font-semibold">{genre.name}</span>
      </div>

      {/* Genre Header Banner */}
      <div className="relative rounded-3xl overflow-hidden bg-[#141720] border border-[#242938] p-8">
        <Disc className="absolute right-10 top-1/2 -translate-y-1/2 w-48 h-48 text-[#2fd17b]/10 pointer-events-none hidden sm:block" />

        <div className="relative z-10 max-w-xl">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#2fd17b] bg-[#142e22] px-3 py-1 rounded-full border border-[#2fd17b]/30">
            KHÁM PHÁ THỂ LOẠI
          </span>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-white mt-3 tracking-tight">
            {genre.name}
          </h1>
          <p className="text-xs sm:text-sm text-gray-400 mt-2 leading-relaxed">
            {genre.description ?? 'Khám phá các tác phẩm thuộc thể loại này.'}
          </p>

          <div className="flex items-center gap-4 mt-4 text-xs text-gray-400">
            <span>{pagination.total} tác phẩm</span>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3 mt-6">
            <button
              type="button"
              onClick={() => handlePlayAll(false)}
              disabled={isLoading || tracks.length === 0}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#2fd17b] hover:bg-[#28b86c] disabled:opacity-50 text-black font-extrabold text-xs transition-colors"
            >
              <Play className="w-4 h-4 fill-black" />
              <span>Phát tất cả</span>
            </button>
            <button
              type="button"
              onClick={() => handlePlayAll(true)}
              disabled={isLoading || tracks.length === 0}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1d2230] hover:bg-[#242a3a] border border-[#2a3042] disabled:opacity-50 text-gray-300 font-semibold text-xs transition-colors"
            >
              <Shuffle className="w-4 h-4" />
              <span>Xáo trộn</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sort & Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#212635] pb-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 text-gray-400 mr-1">
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>Sắp xếp:</span>
          </span>
          {SORT_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => handleSortChange(option.value)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors
                ${sort === option.value ? 'bg-[#525252] text-white' : 'text-gray-400 hover:text-white'}`}
            >
              {option.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-gray-400">{resultRange}</span>
      </div>

      {/* Tracks List */}
      <div className="bg-[#141720] border border-[#212634] rounded-2xl overflow-hidden">
        {isLoading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-gray-400">
            <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
            <span>Đang tải danh sách tác phẩm...</span>
          </div>
        ) : errorState ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-xs text-rose-300">{errorState.message}</p>
            <button
              type="button"
              onClick={() => setRetryKey((key) => key + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#242938] hover:bg-[#30384a] text-xs text-white"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>
          </div>
        ) : tracks.length === 0 ? (
          <div className="py-12 text-center text-gray-500 text-xs">
            Hiện chưa có tác phẩm nào trong thể loại này.
          </div>
        ) : (
          <div className="divide-y divide-[#1b202c]">
            {tracks.map((track, idx) => {
              const isCurrent = currentTrack?.id === track.id;
              const isItemPlaying = isCurrent && isPlaying;
              const absoluteIndex = (pagination.page - 1) * effectiveLimit + idx + 1;
              const isPodcast = track.track_type === 'podcast';

              return (
                <div
                  key={track.id}
                  className={`grid grid-cols-12 items-center px-5 py-3 hover:bg-[#1a1e29] transition-colors group
                    ${isCurrent ? 'bg-[#525252]/40' : ''}`}
                >
                  <div className="col-span-1 flex items-center justify-center text-xs text-gray-500 font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        if (isCurrent) togglePlay();
                        else playTrack(track, tracks);
                      }}
                      className="flex items-center justify-center min-w-[20px] min-h-[20px]"
                      title={isItemPlaying ? 'Tạm dừng' : 'Phát tác phẩm này'}
                      aria-label={isItemPlaying ? `Tạm dừng ${track.title}` : `Phát ${track.title}`}
                    >
                      {isItemPlaying ? (
                        <>
                          <SoundwaveBars className="group-hover:hidden" />
                          <Pause className="w-4 h-4 text-[#2fd17b] fill-current hidden group-hover:block" />
                        </>
                      ) : (
                        <>
                          <span className="group-hover:hidden">{absoluteIndex}</span>
                          <Play className="w-4 h-4 text-[#2fd17b] fill-current hidden group-hover:block" />
                        </>
                      )}
                    </button>
                  </div>

                  <div className="col-span-7 sm:col-span-5 flex items-center gap-3 overflow-hidden pr-2">
                    <img
                      src={track.cover_image_path || DEFAULT_COVER_PATH}
                      alt={track.title}
                      onError={(event) => {
                        if (event.currentTarget.src !== window.location.origin + DEFAULT_COVER_PATH) {
                          event.currentTarget.src = DEFAULT_COVER_PATH;
                        }
                      }}
                      onClick={() => navigate(buildPath(ROUTES.TRACK_DETAIL, { id: track.id }))}
                      className="w-10 h-10 rounded-lg object-cover flex-shrink-0 cursor-pointer border border-[#262c3b]"
                    />
                    <div className="overflow-hidden">
                      <p
                        onClick={() => navigate(buildPath(ROUTES.TRACK_DETAIL, { id: track.id }))}
                        className={`text-xs font-bold truncate cursor-pointer hover:underline
                          ${isCurrent ? 'text-[#2fd17b]' : 'text-white'}`}
                      >
                        {track.title}
                      </p>
                      <p className="text-[11px] text-gray-400 truncate">
                        {track.artist_name}
                        {track.creator?.channelName && track.creator.channelName !== track.artist_name
                          ? ` • ${track.creator.channelName}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="hidden sm:flex sm:col-span-2 items-center gap-2 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold border ${
                        isPodcast
                          ? 'text-purple-300 bg-purple-950/60 border-purple-500/20'
                          : 'text-[#2fd17b] bg-[#142e22] border-[#2fd17b]/25'
                      }`}
                    >
                      {isPodcast ? <Mic className="w-3 h-3" /> : <Music2 className="w-3 h-3" />}
                      <span>{isPodcast ? 'Podcast' : 'Bài hát'}</span>
                    </span>
                  </div>

                  <div className="col-span-4 sm:col-span-4 flex items-center justify-end gap-2 sm:gap-3 text-xs text-gray-400 whitespace-nowrap">
                    <span className="hidden lg:inline text-[11px] text-gray-500 font-mono">
                      {(track.play_count ?? 0).toLocaleString('vi-VN')} lượt
                    </span>
                    <button
                      type="button"
                      onClick={() => (currentUser ? toggleFavorite(track.id) : openModal('login'))}
                      className="p-1.5 hover:text-rose-400"
                      title="Yêu thích"
                      aria-label={`Yêu thích ${track.title}`}
                    >
                      <Heart className={`w-4 h-4 ${isFavorite(track.id) ? 'fill-rose-500 text-rose-500' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openModal('add-to-playlist', track)}
                      className="p-1.5 hover:text-[#2fd17b]"
                      title="Thêm vào playlist"
                      aria-label={`Thêm ${track.title} vào playlist`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <span className="font-mono text-[11px] w-10 text-right">
                      {formatTime(track.duration)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {!isLoading && !errorState && pagination.total > effectiveLimit && (
        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => handlePageChange(Math.max(1, page - 1))}
            disabled={page <= 1}
            className="p-2 rounded-lg bg-[#181c26] text-white disabled:opacity-40"
            aria-label="Trang trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs text-gray-400">
            Trang {pagination.page} / {pageCount}
          </span>
          <button
            type="button"
            onClick={() => handlePageChange(Math.min(pageCount, page + 1))}
            disabled={page >= pageCount}
            className="p-2 rounded-lg bg-[#181c26] text-white disabled:opacity-40"
            aria-label="Trang sau"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Switch to Other Genres */}
      {otherGenres.length > 0 && (
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">
            Khám phá thêm các thể loại khác
          </p>
          <div className="flex flex-wrap gap-2">
            {otherGenres.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => navigate(buildPath(ROUTES.GENRE_DETAIL, { slug: g.slug }))}
                className="px-3.5 py-1.5 rounded-xl bg-[#181c26] hover:bg-[#202534] border border-[#252b3b] text-xs text-gray-300 hover:text-white transition-colors"
              >
                {g.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
