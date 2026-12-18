import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, Play, Shuffle, Heart, Plus, Disc, Loader2, RefreshCw,
} from 'lucide-react';
import { useAudioPlayer } from '../contexts/AudioPlayerContext';
import { useMusic } from '../contexts/MusicContext';
import { useAuth } from '../contexts/AuthContext';
import { fetchTracks, normalizeApiTrack } from '../api/services/tracks';
import { ROUTES, buildPath } from '../router/routes';

const PAGE_SIZE = 10;

export const SCR03_GenreDetail = ({ genreSlug }) => {
  const navigate = useNavigate();
  const { currentTrack, playTrack, togglePlay, formatTime } = useAudioPlayer();
  const {
    genres,
    isLoadingGenres,
    genresError,
    refreshGenres,
    isFavorite,
    toggleFavorite,
  } = useMusic();
  const { openModal, currentUser } = useAuth();
  const [filterType, setFilterType] = useState('all');
  const [page, setPage] = useState(1);
  const [tracks, setTracks] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0 });
  const [isLoadingTracks, setIsLoadingTracks] = useState(false);
  const [tracksError, setTracksError] = useState('');
  const [retryKey, setRetryKey] = useState(0);

  const genre = genres.find((g) => g.slug === genreSlug);

  useEffect(() => {
    setPage(1);
    setFilterType('all');
  }, [genreSlug]);

  useEffect(() => {
    if (!genre) {
      setTracks([]);
      setPagination({ page: 1, limit: PAGE_SIZE, total: 0 });
      return undefined;
    }

    let active = true;
    const controller = new AbortController();
    setIsLoadingTracks(true);
    setTracksError('');

    fetchTracks({
      genreId: genre.id,
      type: filterType,
      sort: 'newest',
      page,
      limit: PAGE_SIZE,
      signal: controller.signal,
    }).then((result) => {
      if (!active || controller.signal.aborted) return;
      if (result.ok && Array.isArray(result.data)) {
        setTracks(result.data.map(normalizeApiTrack));
        setPagination(result.pagination || { page, limit: PAGE_SIZE, total: result.data.length });
      } else {
        setTracksError(
          result.status === 0
            ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
            : result.error?.message || 'Không thể tải danh sách tác phẩm.',
        );
        setTracks([]);
      }
      setIsLoadingTracks(false);
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [genre, filterType, page, retryKey]);

  const handlePlayAll = (shuffle = false) => {
    if (!tracks.length) return;
    const list = [...tracks];
    if (shuffle) list.sort(() => Math.random() - 0.5);
    playTrack(list[0], list);
  };

  const changeFilterType = (value) => {
    setFilterType(value);
    setPage(1);
  };

  if (isLoadingGenres && !genre) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-sm text-gray-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
        <span>Đang tải thông tin thể loại...</span>
      </div>
    );
  }

  if (!genre) {
    return (
      <div className="py-20 text-center space-y-4 max-w-md mx-auto">
        <Disc className="w-14 h-14 text-gray-600 mx-auto" />
        {genresError ? (
          <>
            <p className="text-sm text-rose-300">{genresError}</p>
            <button
              type="button"
              onClick={refreshGenres}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#242938] hover:bg-[#30384a] text-xs text-white"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Thử lại
            </button>
          </>
        ) : (
          <>
            <h2 className="text-xl font-bold text-white">Không tìm thấy thể loại</h2>
            <p className="text-xs text-gray-400">Thể loại này không tồn tại hoặc đã bị thay đổi đường dẫn.</p>
            <button
              type="button"
              onClick={() => navigate(ROUTES.HOME)}
              className="px-5 py-2.5 rounded-xl bg-[#2fd17b] text-black font-extrabold text-xs shadow-brand-glow"
            >
              Quay lại Trang chủ
            </button>
          </>
        )}
      </div>
    );
  }

  const pageCount = Math.max(1, Math.ceil((pagination.total || 0) / PAGE_SIZE));

  return (
    <div className="space-y-6 pb-12">
      {/* Breadcrumb & Back Navigation */}
      <div className="flex items-center gap-3 text-xs text-gray-400">
        <button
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
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#171a24] to-[#11131a] border border-[#242938] p-8 shadow-2xl">
        <div className="absolute right-0 top-0 bottom-0 w-1/2 opacity-25 pointer-events-none bg-gradient-to-bl from-[#2fd17b]/30 via-transparent to-transparent" />
        <Disc className="absolute right-10 top-1/2 -translate-y-1/2 w-48 h-48 text-[#2fd17b]/10 pointer-events-none hidden sm:block" />

        <div className="relative z-10 max-w-xl">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#2fd17b] bg-[#142e22] px-3 py-1 rounded-full border border-[#2fd17b]/30">
            KHÁM PHÁ THỂ LOẠI
          </span>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-white mt-3 tracking-tight">
            {genre.name}
          </h1>
          <p className="text-xs sm:text-sm text-gray-400 mt-2 leading-relaxed">
            {genre.description || 'Khám phá các tác phẩm thuộc thể loại này.'}
          </p>

          <div className="flex items-center gap-4 mt-4 text-xs text-gray-400">
            <span>{pagination.total} tác phẩm</span>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3 mt-6">
            <button
              onClick={() => handlePlayAll(false)}
              disabled={tracks.length === 0}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#2fd17b] hover:bg-[#28b86c] disabled:opacity-50 text-black font-extrabold text-xs shadow-brand-glow transition-all"
            >
              <Play className="w-4 h-4 fill-black" />
              <span>Phát tất cả</span>
            </button>
            <button
              onClick={() => handlePlayAll(true)}
              disabled={tracks.length === 0}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1d2230] hover:bg-[#242a3a] border border-[#2a3042] disabled:opacity-50 text-gray-300 font-semibold text-xs transition-colors"
            >
              <Shuffle className="w-4 h-4" />
              <span>Xáo trộn</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between border-b border-[#212635] pb-3">
        <div className="flex items-center gap-2 text-xs">
          <button
            onClick={() => changeFilterType('all')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors
              ${filterType === 'all' ? 'bg-[#525252] text-white' : 'text-gray-400 hover:text-white'}`}
          >
            Tất cả
          </button>
          <button
            onClick={() => changeFilterType('music')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors
              ${filterType === 'music' ? 'bg-[#525252] text-white' : 'text-gray-400 hover:text-white'}`}
          >
            Bài hát
          </button>
          <button
            onClick={() => changeFilterType('podcast')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors
              ${filterType === 'podcast' ? 'bg-[#525252] text-white' : 'text-gray-400 hover:text-white'}`}
          >
            Podcast
          </button>
        </div>
      </div>

      {/* Tracks List */}
      <div className="bg-[#141720] border border-[#212634] rounded-2xl overflow-hidden">
        {isLoadingTracks ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-gray-400">
            <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
            <span>Đang tải danh sách tác phẩm...</span>
          </div>
        ) : tracksError ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-xs text-rose-300">{tracksError}</p>
            <button
              type="button"
              onClick={() => setRetryKey((key) => key + 1)}
              className="px-3 py-1.5 rounded-lg bg-[#242938] hover:bg-[#30384a] text-xs text-white"
            >
              Thử lại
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
              const absoluteIndex = (pagination.page - 1) * PAGE_SIZE + idx + 1;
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
                      className="group-hover:hidden"
                      title={isCurrent ? 'Tạm dừng' : 'Phát bài này'}
                    >
                      {absoluteIndex}
                    </button>
                    <Play
                      onClick={() => {
                        if (isCurrent) togglePlay();
                        else playTrack(track, tracks);
                      }}
                      className="w-4 h-4 text-[#2fd17b] fill-current hidden group-hover:block cursor-pointer"
                    />
                  </div>

                  <div className="col-span-7 flex items-center gap-3 overflow-hidden">
                    <img
                      src={track.cover_image_path}
                      alt={track.title}
                      className="w-10 h-10 rounded-lg object-cover flex-shrink-0"
                    />
                    <div className="overflow-hidden">
                      <p
                        onClick={() => navigate(buildPath(ROUTES.TRACK_DETAIL, { id: track.id }))}
                        className={`text-xs font-bold truncate cursor-pointer hover:underline
                          ${isCurrent ? 'text-[#2fd17b]' : 'text-white'}`}
                      >
                        {track.title}
                      </p>
                      <p className="text-[11px] text-gray-400 truncate">{track.artist_name}</p>
                    </div>
                  </div>

                  <div className="col-span-4 flex items-center justify-end gap-3 text-xs text-gray-400">
                    <button
                      onClick={() => currentUser ? toggleFavorite(track.id) : openModal('login')}
                      className="p-1.5 hover:text-rose-400"
                    >
                      <Heart className={`w-4 h-4 ${isFavorite(track.id) ? 'fill-rose-500 text-rose-500' : ''}`} />
                    </button>
                    <button
                      onClick={() => openModal('add-to-playlist', track)}
                      className="p-1.5 hover:text-[#2fd17b]"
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

      {!isLoadingTracks && !tracksError && pagination.total > PAGE_SIZE && (
        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={page <= 1}
            className="p-2 rounded-lg bg-[#181c26] text-white disabled:opacity-40"
            aria-label="Trang trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs text-gray-400">Trang {pagination.page} / {pageCount}</span>
          <button
            type="button"
            onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
            disabled={page >= pageCount}
            className="p-2 rounded-lg bg-[#181c26] text-white disabled:opacity-40"
            aria-label="Trang sau"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Switch to Other Genres */}
      {genres.some((g) => g.slug !== genreSlug) && (
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">
            Khám phá thêm các thể loại khác
          </p>
          <div className="flex flex-wrap gap-2">
            {genres.filter((g) => g.slug !== genreSlug).map((g) => (
              <button
                key={g.id}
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
