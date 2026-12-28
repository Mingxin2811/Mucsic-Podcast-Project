import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Play, Heart, Plus, Music2, Mic, X, SlidersHorizontal, ChevronLeft, ChevronRight } from 'lucide-react';
import { fetchGenres, fetchTracks, normalizeApiTrack } from '../api/services/tracks';
import { useAudioPlayer } from '../contexts/AudioPlayerContext';
import { useMusic } from '../contexts/MusicContext';
import { useAuth } from '../contexts/AuthContext';
import { ROUTES, buildPath } from '../router/routes';

const PAGE_SIZE = 10;

function validateKeyword(value) {
  const trimmed = value.trim();
  if ([...trimmed].length > 100) return 'Từ khóa tối đa 100 ký tự.';
  if (trimmed && trimmed.split(/\s+/u).length > 10) return 'Từ khóa tối đa 10 từ.';
  return '';
}

export const SCR02_Search = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = searchParams.get('q') || '';
  const isPodcastTab = searchParams.get('tab') === 'podcasts';
  const selectedType = isPodcastTab
    ? 'podcast'
    : searchParams.get('type') === 'music'
      ? 'music'
      : 'all';
  const selectedGenreId = searchParams.get('genre') || 'all';
  const sortBy = searchParams.get('sort') === 'trending' ? 'trending' : 'newest';
  const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const { currentTrack, playTrack, formatTime } = useAudioPlayer();
  const { isFavorite, toggleFavorite } = useMusic();
  const { openModal, currentUser } = useAuth();
  const [genres, setGenres] = useState([]);
  const [tracks, setTracks] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [genreError, setGenreError] = useState('');
  const keywordError = validateKeyword(searchQuery);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    fetchGenres().then((result) => {
      if (!active) return;
      if (result.ok && Array.isArray(result.data)) setGenres(result.data);
      else setGenreError('Không tải được danh sách thể loại.');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (keywordError) {
      setTracks([]);
      setPagination({ page, limit: PAGE_SIZE, total: 0 });
      setLoading(false);
      setError('');
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    setError('');
    const timer = window.setTimeout(async () => {
      const result = await fetchTracks({
        keyword: searchQuery,
        genreId: selectedGenreId,
        type: selectedType,
        sort: sortBy,
        page,
        limit: PAGE_SIZE,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (!result.ok || !Array.isArray(result.data) || !result.pagination) {
        setError(result.status === 0 ? 'Không kết nối được máy chủ. Kiểm tra kết nối rồi thử lại.' : 'Không tải được kết quả tìm kiếm. Vui lòng thử lại.');
        setTracks([]);
      } else {
        setTracks(result.data.map(normalizeApiTrack));
        setPagination(result.pagination);
      }
      setLoading(false);
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [searchQuery, selectedGenreId, selectedType, sortBy, page, keywordError, retryKey]);

  const pageCount = Math.max(1, Math.ceil(pagination.total / PAGE_SIZE));
  const resultRange = useMemo(() => {
    if (!pagination.total) return '0 tác phẩm';
    const first = (pagination.page - 1) * pagination.limit + 1;
    return `${first}–${Math.min(first + tracks.length - 1, pagination.total)} / ${pagination.total} tác phẩm`;
  }, [pagination, tracks.length]);

  const updateParams = (mutator) => {
    const next = new URLSearchParams(searchParams);
    mutator(next);
    setSearchParams(next, { replace: true });
  };

  const updateSearch = (value) => {
    updateParams((next) => {
      if (value) next.set('q', value);
      else next.delete('q');
      next.delete('page');
    });
  };

  const changeGenre = (genreId) => {
    updateParams((next) => {
      if (genreId && genreId !== 'all') next.set('genre', String(genreId));
      else next.delete('genre');
      next.delete('page');
    });
  };

  const changeType = (type) => {
    updateParams((next) => {
      next.delete('tab');
      next.delete('type');
      if (type === 'podcast') next.set('tab', 'podcasts');
      else if (type === 'music') next.set('type', 'music');
      next.delete('page');
    });
  };

  const changeSort = (value) => {
    updateParams((next) => {
      if (value === 'trending') next.set('sort', 'trending');
      else next.delete('sort');
      next.delete('page');
    });
  };

  const changePage = (nextPage) => {
    updateParams((next) => {
      if (nextPage > 1) next.set('page', String(nextPage));
      else next.delete('page');
    });
  };

  const retry = () => {
    setError('');
    setLoading(true);
    setRetryKey((current) => current + 1);
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-extrabold text-white tracking-tight">
          {isPodcastTab ? 'Khám phá Podcast' : 'Tìm kiếm tác phẩm'}
        </h1>
        <p className="text-xs text-gray-400 mt-1">
          {isPodcastTab
            ? 'Khám phá và tìm kiếm các tập podcast theo chủ đề hoặc host'
            : 'Tìm theo tên tác phẩm hoặc nghệ sĩ / host'}
        </p>
      </div>

      <div className="relative">
        <Search className="w-5 h-5 text-gray-400 absolute left-4 top-3.5 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          maxLength={200}
          onChange={(event) => updateSearch(event.target.value)}
          placeholder={isPodcastTab ? 'Nhập tên tập podcast hoặc host...' : 'Nhập tên tác phẩm hoặc nghệ sĩ / host...'}
          aria-label="Từ khóa tìm kiếm"
          aria-invalid={Boolean(keywordError)}
          className="w-full bg-[#161922] hover:bg-[#1a1e28] focus:bg-[#1b202c] text-sm text-white placeholder-gray-500 pl-12 pr-10 py-3.5 rounded-2xl border border-[#262c3c] focus:border-[#2fd17b] focus:outline-none transition-colors"
        />
        {searchQuery && <button aria-label="Xóa từ khóa" onClick={() => updateSearch('')} className="absolute right-3.5 top-3.5 text-gray-400 hover:text-white"><X className="w-5 h-5" /></button>}
        {keywordError && <p role="alert" className="text-xs text-rose-400 mt-2">{keywordError}</p>}
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
          {[{ id: 'all', name: 'Tất cả thể loại' }, ...genres].map((genre) => (
            <button key={genre.id} onClick={() => changeGenre(String(genre.id))} className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${selectedGenreId === String(genre.id) ? 'bg-[#525252] text-white font-extrabold' : 'bg-[#181c26] text-gray-400 hover:text-white hover:bg-[#202534] border border-[#252b3b]'}`}>
              {genre.name}
            </button>
          ))}
        </div>
        {genreError && <p role="status" className="text-xs text-amber-300">{genreError}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1.5 bg-[#141720] p-1 rounded-xl border border-[#212635]">
            {[['all', 'Tất cả'], ['music', 'Bài hát'], ['podcast', 'Podcast']].map(([type, label]) => (
              <button key={type} onClick={() => changeType(type)} className={`px-3 py-1 rounded-lg text-xs font-semibold ${selectedType === type ? 'bg-[#525252] text-white' : 'text-gray-400'}`}>{type === 'music' ? <Music2 className="inline w-3.5 h-3.5 mr-1" /> : type === 'podcast' ? <Mic className="inline w-3.5 h-3.5 mr-1" /> : null}{label}</button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-400">
            <SlidersHorizontal className="w-4 h-4 text-gray-500" /><span>Sắp xếp:</span>
            <select value={sortBy} onChange={(event) => changeSort(event.target.value)} className="bg-[#181c26] border border-[#262c3b] rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#2fd17b]">
              <option value="newest">Mới phát hành</option><option value="trending">Lượt nghe nhiều nhất</option>
            </select>
          </div>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Kết quả {resultRange}</p>
        </div>
        {loading ? (
          <div role="status" className="py-16 text-center bg-[#141720] rounded-3xl border border-[#202534] text-sm text-gray-300">Đang tải kết quả...</div>
        ) : error ? (
          <div className="py-12 text-center bg-[#141720] rounded-3xl border border-[#202534] space-y-3"><p role="alert" className="text-sm text-rose-300">{error}</p><button onClick={retry} className="px-4 py-2 rounded-xl bg-[#242938] hover:bg-[#30384a] text-sm text-white">Thử lại</button></div>
        ) : tracks.length === 0 ? (
          <div className="py-16 text-center bg-[#141720] rounded-3xl border border-[#202534] space-y-3"><Search className="w-10 h-10 text-gray-600 mx-auto" /><h4 className="text-base font-bold text-white">{searchQuery.trim() ? 'Không tìm thấy tác phẩm phù hợp' : 'Chưa có tác phẩm phù hợp'}</h4><p className="text-xs text-gray-400 max-w-sm mx-auto">Thử từ khóa khác hoặc thay đổi bộ lọc.</p></div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tracks.map((track) => {
              const isCurrent = currentTrack?.id === track.id;
              return <div key={track.id} className={`flex items-center justify-between p-3 rounded-2xl bg-[#161922] hover:bg-[#1b202c] border border-[#232938] transition-all group ${isCurrent ? 'border-[#686868] bg-[#525252]/40' : ''}`}>
                <div className="flex items-center gap-3 overflow-hidden min-w-0">
                  <button type="button" aria-label={`Phát ${track.title}`} onClick={() => playTrack(track, tracks)} className="relative w-14 h-14 rounded-xl overflow-hidden bg-[#202534] flex-shrink-0 cursor-pointer">
                    <img src={track.cover_image_path} alt={track.title} className="w-full h-full object-cover" />
                    <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"><Play className="w-5 h-5 text-[#2fd17b] fill-current" /></span>
                  </button>
                  <div className="overflow-hidden min-w-0">
                    <button type="button" onClick={() => navigate(buildPath(ROUTES.TRACK_DETAIL, { id: track.id }))} className={`text-sm font-bold truncate text-left hover:underline ${isCurrent ? 'text-[#2fd17b]' : 'text-white'}`}>{track.title}</button>
                    <p className="text-xs text-gray-400 truncate mt-0.5">{track.artist_name}</p>
                    <div className="flex items-center gap-2 mt-1"><span className="text-[10px] text-white bg-[#1f2433] border border-[#2d3448] px-2 py-0.5 rounded font-semibold">{track.track_type === 'podcast' ? 'Podcast' : 'Bài hát'}</span>{track.genre_name && <span className="text-[10px] text-gray-400 truncate">{track.genre_name}</span>}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0 pl-2">
                  <button onClick={() => currentUser ? toggleFavorite(track.id) : openModal('login')} className="p-1.5 text-gray-400 hover:text-rose-400 transition-colors" title="Yêu thích"><Heart className={`w-4 h-4 ${isFavorite(track.id) ? 'fill-rose-500 text-rose-500' : ''}`} /></button>
                  <button onClick={() => currentUser ? openModal('add-to-playlist', track) : openModal('login')} className="p-1.5 text-gray-400 hover:text-[#2fd17b] transition-colors" title="Thêm vào playlist"><Plus className="w-4 h-4" /></button>
                  <span className="text-xs font-mono text-gray-400 ml-1">{formatTime(track.duration)}</span>
                </div>
              </div>;
            })}
          </div>
        )}
        {!loading && !error && pagination.total > PAGE_SIZE && <div className="flex items-center justify-center gap-4 mt-6">
          <button disabled={page <= 1} onClick={() => changePage(page - 1)} className="p-2 rounded-lg bg-[#181c26] text-white disabled:opacity-40" aria-label="Trang trước"><ChevronLeft className="w-4 h-4" /></button>
          <span className="text-xs text-gray-400">Trang {pagination.page} / {pageCount}</span>
          <button disabled={page >= pageCount} onClick={() => changePage(page + 1)} className="p-2 rounded-lg bg-[#181c26] text-white disabled:opacity-40" aria-label="Trang sau"><ChevronRight className="w-4 h-4" /></button>
        </div>}
      </div>
    </div>
  );
};
