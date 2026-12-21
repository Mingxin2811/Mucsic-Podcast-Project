import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Play, Pause, Heart, Plus, CheckCircle2,
  TrendingUp, Disc, ChevronRight, RefreshCw, Loader2,
} from 'lucide-react';
import { useAudioPlayer } from '../contexts/AudioPlayerContext';
import { useMusic } from '../contexts/MusicContext';
import { useAuth } from '../contexts/AuthContext';
import { ROUTES, buildPath } from '../router/routes';
import { SoundwaveBars } from '../components/common/SoundwaveOverlay';

export const SCR01_Home = () => {
  const navigate = useNavigate();
  const { currentTrack, isPlaying, togglePlay, playTrack, formatTime } = useAudioPlayer();
  const {
    trendingTracks,
    isLoadingTrending,
    trendingError,
    refreshTrending,
    genres,
    isLoadingGenres,
    genresError,
    refreshGenres,
    isFavorite,
    toggleFavorite,
  } = useMusic();
  const { openModal, currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'music' | 'podcast'

  const activeTracks = trendingTracks;
  const heroTrack = activeTracks[0];
  const isHeroPlaying = currentTrack?.id === heroTrack?.id && isPlaying;

  const trendingTracksForTab = activeTracks
    .filter((t) => activeTab === 'all' || t.track_type === activeTab)
    .slice(0, 8);

  const handleTrackClick = (track) => {
    navigate(buildPath(ROUTES.TRACK_DETAIL, { id: track.id }));
  };

  const handleGenreClick = (slug) => {
    navigate(buildPath(ROUTES.GENRE_DETAIL, { slug }));
  };

  return (
    <div className="space-y-8 pb-12">
      {/* 1. HERO SPOTLIGHT BANNER */}
      {isLoadingTrending && !heroTrack ? (
        <section className="rounded-3xl bg-[#171b24] border border-[#242b3b] p-10 flex items-center justify-center gap-2 text-sm text-gray-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
          <span>Đang tải tác phẩm nổi bật...</span>
        </section>
      ) : trendingError && !heroTrack ? (
        <section className="rounded-3xl bg-[#171b24] border border-[#242b3b] p-10 text-center space-y-3">
          <p className="text-sm text-rose-300">{trendingError}</p>
          <button
            type="button"
            onClick={refreshTrending}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#242938] hover:bg-[#30384a] text-xs text-white"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Thử lại
          </button>
        </section>
      ) : !heroTrack ? (
        <section className="rounded-3xl bg-[#171b24] border border-[#242b3b] p-10 text-center text-sm text-gray-400">
          Chưa có tác phẩm nào được phát hành.
        </section>
      ) : (
        <section className="relative rounded-3xl overflow-hidden bg-[#141720] border border-[#242b3b] p-8 lg:p-10">
          {/* Background artwork with solid flat overlay */}
          <div className="absolute inset-0 z-0 opacity-25">
            <img
              src={heroTrack.cover_image_path}
              alt={heroTrack.title}
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-[#0e1015]/75" />
          </div>

          <div className="relative z-10 max-w-2xl">
            {/* Verified Badge */}
            <div className="flex items-center gap-2 mb-3">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#2fd17b] bg-[#142e22] border border-[#2fd17b]/30 px-3 py-1 rounded-full">
                <CheckCircle2 className="w-3.5 h-3.5" /> Nổi bật nhất tuần này
              </span>
              <span className="text-xs text-gray-400 font-mono">
                {(heroTrack.play_count ?? 0).toLocaleString('vi-VN')} lượt nghe
              </span>
            </div>

            {/* Title & Artist */}
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight leading-tight">
              {heroTrack.artist_name}
            </h1>
            <p className="text-lg sm:text-xl font-medium text-gray-200 mt-2">
              {heroTrack.title}
            </p>
            <p className="text-xs sm:text-sm text-gray-400 mt-2 max-w-lg line-clamp-2 leading-relaxed">
              {heroTrack.genre_name
                ? `Thể loại ${heroTrack.genre_name} • ${heroTrack.track_type === 'podcast' ? 'Podcast' : 'Bài hát'} đang được nghe nhiều nhất trên SOUNDWAVE.`
                : 'Tác phẩm đang đứng đầu danh sách thịnh hành tuần này trên SOUNDWAVE.'}
            </p>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-4 mt-6">
              <button
                onClick={() => {
                  if (currentTrack?.id === heroTrack.id) {
                    togglePlay();
                  } else {
                    playTrack(heroTrack, activeTracks);
                  }
                }}
                className="flex items-center gap-2.5 px-7 py-3 rounded-2xl bg-[#2fd17b] hover:bg-[#28b86c] text-black font-extrabold text-sm transition-colors duration-200 active:scale-95"
              >
                {isHeroPlaying ? (
                  <>
                    <Pause className="w-5 h-5 fill-black" />
                    <span>Tạm dừng</span>
                  </>
                ) : (
                  <>
                    <Play className="w-5 h-5 fill-black" />
                    <span>Phát ngay</span>
                  </>
                )}
              </button>

              <button
                onClick={() => handleTrackClick(heroTrack)}
                className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#1d2230] hover:bg-[#252b3d] border border-[#2b3345] text-white font-semibold text-sm transition-colors"
              >
                <span>Xem chi tiết & Lời bài hát</span>
                <ChevronRight className="w-4 h-4 text-gray-400" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 2. TRENDING & POPULAR SECTION */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#2fd17b]" />
              <span>BẢNG XẾP HẠNG THỊNH HÀNH</span>
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">Các tác phẩm được nghe nhiều nhất tuần này</p>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#161922] border border-[#242938] self-start">
            <button
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all
                ${activeTab === 'all' ? 'bg-[#525252] text-white' : 'text-gray-400 hover:text-white'}`}
            >
              Tất cả
            </button>
            <button
              onClick={() => setActiveTab('music')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all
                ${activeTab === 'music' ? 'bg-[#525252] text-white' : 'text-gray-400 hover:text-white'}`}
            >
              Nhạc Hot
            </button>
            <button
              onClick={() => setActiveTab('podcast')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all
                ${activeTab === 'podcast' ? 'bg-[#525252] text-white' : 'text-gray-400 hover:text-white'}`}
            >
              Podcast Hot
            </button>
          </div>
        </div>

        {/* Tracks Table */}
        <div className="bg-[#141720] border border-[#212634] rounded-2xl overflow-hidden">
          {/* Table Header */}
          <div className="grid grid-cols-12 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-gray-500 border-b border-[#1f2433]">
            <span className="col-span-1 text-center">#</span>
            <span className="col-span-6 sm:col-span-5">Tiêu đề tác phẩm</span>
            <span className="hidden sm:block sm:col-span-4">Thể loại / Kênh</span>
            <span className="col-span-5 sm:col-span-2 text-right">Thời lượng & Thao tác</span>
          </div>

          {/* Table Body */}
          {isLoadingTrending && activeTracks.length === 0 ? (
            <div className="py-14 flex items-center justify-center gap-2 text-xs text-gray-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
              <span>Đang tải bảng xếp hạng...</span>
            </div>
          ) : trendingError && activeTracks.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-xs text-rose-300">{trendingError}</p>
              <button
                type="button"
                onClick={refreshTrending}
                className="px-3 py-1.5 rounded-lg bg-[#242938] hover:bg-[#30384a] text-xs text-white"
              >
                Thử lại
              </button>
            </div>
          ) : trendingTracksForTab.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-500">
              Chưa có tác phẩm nào trong nhóm này.
            </div>
          ) : (
            <div className="divide-y divide-[#1b202c]">
              {trendingTracksForTab.map((track, idx) => {
                const isCurrent = currentTrack?.id === track.id;
                const isItemPlaying = isCurrent && isPlaying;

                return (
                  <div
                    key={track.id}
                    className={`grid grid-cols-12 items-center px-5 py-3.5 hover:bg-[#1a1e29] transition-colors group
                      ${isCurrent ? 'bg-[#525252]/40' : ''}`}
                  >
                    {/* # Index or Play button */}
                    <div className="col-span-1 flex items-center justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          if (isCurrent) togglePlay();
                          else playTrack(track, activeTracks);
                        }}
                        className="text-xs font-bold text-gray-400 group-hover:text-white flex items-center justify-center min-w-[20px] min-h-[20px]"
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
                            <span className="group-hover:hidden">{idx + 1}</span>
                            <Play className="w-4 h-4 text-[#2fd17b] fill-current hidden group-hover:block" />
                          </>
                        )}
                      </button>
                    </div>

                    {/* Title & Cover & Artist */}
                    <div className="col-span-6 sm:col-span-5 flex items-center gap-3.5 overflow-hidden pr-2">
                      <img
                        src={track.cover_image_path}
                        alt={track.title}
                        className="w-11 h-11 rounded-xl object-cover border border-[#262c3b] flex-shrink-0 cursor-pointer"
                        onClick={() => handleTrackClick(track)}
                      />
                      <div className="overflow-hidden">
                        <p
                          onClick={() => handleTrackClick(track)}
                          className={`text-sm font-bold truncate cursor-pointer hover:underline
                            ${isCurrent ? 'text-[#2fd17b]' : 'text-white'}`}
                        >
                          {track.title}
                        </p>
                        <p className="text-xs text-gray-400 truncate mt-0.5">
                          {track.artist_name}
                        </p>
                      </div>
                    </div>

                    {/* Genre / Channel */}
                    <div className="hidden sm:flex sm:col-span-4 items-center gap-2">
                      <span
                        onClick={() => track.genre_slug && handleGenreClick(track.genre_slug)}
                        className="text-xs text-gray-300 bg-[#1c212e] hover:bg-[#252c3e] px-2.5 py-1 rounded-lg border border-[#272d3e] cursor-pointer transition-colors"
                      >
                        {track.genre_name || 'Khác'}
                      </span>
                      {track.track_type === 'podcast' && (
                        <span className="text-[10px] text-purple-400 bg-purple-950/60 px-2 py-0.5 rounded font-semibold border border-purple-500/20">
                          Podcast
                        </span>
                      )}
                    </div>

                    {/* Duration, Favorite, Add to Playlist */}
                    <div className="col-span-5 sm:col-span-2 flex items-center justify-end gap-2.5 text-xs text-gray-400">
                      <button
                        onClick={() => currentUser ? toggleFavorite(track.id) : openModal('login')}
                        className="p-1.5 hover:text-rose-400 transition-colors"
                        title="Yêu thích"
                      >
                        <Heart className={`w-4 h-4 ${isFavorite(track.id) ? 'fill-rose-500 text-rose-500' : ''}`} />
                      </button>

                      <button
                        onClick={() => openModal('add-to-playlist', track)}
                        className="p-1.5 hover:text-[#2fd17b] transition-colors"
                        title="Thêm vào playlist"
                      >
                        <Plus className="w-4 h-4" />
                      </button>

                      <span className="font-mono text-gray-400 w-12 text-right">
                        {formatTime(track.duration)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 3. GENRES EXPLORE ROW */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <Disc className="w-5 h-5 text-[#2fd17b]" />
            <span>KHÁM PHÁ CÁC THỂ LOẠI NỔI BẬT</span>
          </h2>
        </div>

        {isLoadingGenres && genres.length === 0 ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-gray-400">
            <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
            <span>Đang tải danh sách thể loại...</span>
          </div>
        ) : genresError && genres.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <p className="text-xs text-rose-300">{genresError}</p>
            <button
              type="button"
              onClick={refreshGenres}
              className="px-3 py-1.5 rounded-lg bg-[#242938] hover:bg-[#30384a] text-xs text-white"
            >
              Thử lại
            </button>
          </div>
        ) : genres.length === 0 ? (
          <p className="text-xs text-gray-500">Chưa có thể loại nào.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {genres.slice(0, 6).map((genre) => (
              <div
                key={genre.id}
                onClick={() => handleGenreClick(genre.slug)}
                className="relative aspect-[4/3] rounded-2xl overflow-hidden cursor-pointer group border border-[#242a3a] bg-[#141720] hover:bg-[#1a1f2b] transition-colors"
              >
                <div className="w-full h-full bg-[#161b24] flex items-center justify-center transition-colors group-hover:bg-[#1c2420]">
                  <Disc className="w-10 h-10 text-[#2fd17b]/40" />
                </div>
                <div className="absolute inset-0 bg-black/45 flex flex-col justify-end p-3">
                  <h4 className="font-bold text-white text-xs group-hover:text-[#2fd17b] transition-colors">
                    {genre.name}
                  </h4>
                  <p className="text-[10px] text-gray-400 line-clamp-1">{genre.description || 'Khám phá thể loại'}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
