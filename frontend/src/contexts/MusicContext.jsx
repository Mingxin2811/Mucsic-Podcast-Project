import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  fetchGenres,
  fetchTrending,
  normalizeApiTrack,
} from '../api/services/tracks';
import {
  addTrackToPlaylist as apiAddTrackToPlaylist,
  createPlaylist as apiCreatePlaylist,
  deletePlaylist as apiDeletePlaylist,
  fetchPlaylists,
  removeTrackFromPlaylist as apiRemoveTrackFromPlaylist,
  updatePlaylist as apiUpdatePlaylist,
} from '../api/services/playlists';

const MusicContext = createContext();

// Backend chưa có API favorites: danh sách yêu thích chỉ lưu cục bộ trên trình duyệt.
const FAVORITES_STORAGE_KEY = 'soundwave_favorites';
const LEGACY_STORAGE_KEYS = ['soundwave_tracks', 'soundwave_genres', 'soundwave_playlists'];

function readFavorites() {
  try {
    const saved = localStorage.getItem(FAVORITES_STORAGE_KEY);
    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const MusicProvider = ({ children }) => {
  const { currentUser, authorizedFetch } = useAuth();

  const [favorites, setFavorites] = useState(readFavorites);
  const [genres, setGenres] = useState([]);
  const [isLoadingGenres, setIsLoadingGenres] = useState(true);
  const [genresError, setGenresError] = useState('');
  const [trendingTracks, setTrendingTracks] = useState([]);
  const [isLoadingTrending, setIsLoadingTrending] = useState(true);
  const [trendingError, setTrendingError] = useState('');
  const [playlists, setPlaylists] = useState([]);
  const [isLoadingPlaylists, setIsLoadingPlaylists] = useState(false);
  const [playlistsError, setPlaylistsError] = useState('');
  const [playlistVersion, setPlaylistVersion] = useState(0);

  useEffect(() => {
    LEGACY_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
  }, []);

  useEffect(() => {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
  }, [favorites]);

  const refreshGenres = useCallback(async () => {
    setIsLoadingGenres(true);
    setGenresError('');
    const result = await fetchGenres();
    if (result.ok && Array.isArray(result.data)) {
      setGenres(result.data);
    } else {
      setGenresError(
        result.status === 0
          ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
          : result.error?.message || 'Không thể tải danh sách thể loại.',
      );
    }
    setIsLoadingGenres(false);
    return result;
  }, []);

  useEffect(() => {
    refreshGenres();
  }, [refreshGenres]);

  const refreshTrending = useCallback(async () => {
    setIsLoadingTrending(true);
    setTrendingError('');
    const result = await fetchTrending({ limit: 10 });
    if (result.ok && result.data) {
      const combined = [
        ...(Array.isArray(result.data.music) ? result.data.music : []),
        ...(Array.isArray(result.data.podcasts) ? result.data.podcasts : []),
      ].map(normalizeApiTrack);
      combined.sort((a, b) => (b.play_count ?? 0) - (a.play_count ?? 0));
      setTrendingTracks(combined);
    } else {
      setTrendingError(
        result.status === 0
          ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
          : result.error?.message || 'Không thể tải danh sách thịnh hành.',
      );
    }
    setIsLoadingTrending(false);
    return result;
  }, []);

  useEffect(() => {
    refreshTrending();
  }, [refreshTrending]);

  const refreshPlaylists = useCallback(async ({ signal } = {}) => {
    if (!currentUser) {
      setPlaylists([]);
      setPlaylistsError('');
      setIsLoadingPlaylists(false);
      return { ok: true, data: [] };
    }

    setIsLoadingPlaylists(true);
    setPlaylistsError('');
    const result = await fetchPlaylists(authorizedFetch, { signal });
    if (signal?.aborted) return result;
    if (result.ok && Array.isArray(result.data)) {
      setPlaylists(result.data);
    } else if (result.status !== 401) {
      setPlaylistsError(
        result.status === 0
          ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
          : result.error?.message || 'Không thể tải danh sách phát từ máy chủ.',
      );
    }
    setIsLoadingPlaylists(false);
    return result;
  }, [authorizedFetch, currentUser]);

  useEffect(() => {
    const controller = new AbortController();
    setPlaylists([]);
    setPlaylistsError('');
    refreshPlaylists({ signal: controller.signal });
    return () => {
      controller.abort();
    };
  }, [currentUser?.id, refreshPlaylists]);

  const toggleFavorite = (trackId) => {
    const id = Number(trackId);
    if (!Number.isInteger(id)) return;
    setFavorites((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const isFavorite = (trackId) => favorites.includes(Number(trackId));

  const bumpPlaylistVersion = useCallback(() => {
    setPlaylistVersion((v) => v + 1);
  }, []);

  const createPlaylist = useCallback(async ({ title, description }) => {
    const result = await apiCreatePlaylist(authorizedFetch, { title, description });
    if (result.ok && result.data) {
      setPlaylists((prev) => [result.data, ...prev]);
      bumpPlaylistVersion();
      return { ok: true, playlist: result.data, result };
    }
    return { ok: false, result };
  }, [authorizedFetch, bumpPlaylistVersion]);

  const updatePlaylist = useCallback(async (playlistId, payload) => {
    const result = await apiUpdatePlaylist(authorizedFetch, playlistId, payload);
    if (result.ok && result.data) {
      setPlaylists((prev) => prev.map((item) => (
        item.id === Number(playlistId) ? { ...item, ...result.data } : item
      )));
      bumpPlaylistVersion();
      return { ok: true, playlist: result.data, result };
    }
    return { ok: false, result };
  }, [authorizedFetch, bumpPlaylistVersion]);

  const deletePlaylist = useCallback(async (playlistId) => {
    const result = await apiDeletePlaylist(authorizedFetch, playlistId);
    if (result.ok) {
      setPlaylists((prev) => prev.filter((item) => item.id !== Number(playlistId)));
      bumpPlaylistVersion();
      await refreshPlaylists();
      return { ok: true, result };
    }
    return { ok: false, result };
  }, [authorizedFetch, bumpPlaylistVersion, refreshPlaylists]);

  const addTrackToPlaylist = useCallback(async (playlistId, trackId) => {
    const result = await apiAddTrackToPlaylist(authorizedFetch, playlistId, trackId);
    if (result.ok) {
      bumpPlaylistVersion();
      await refreshPlaylists();
      return { ok: true, added: result.status === 201, result };
    }
    return { ok: false, result };
  }, [authorizedFetch, bumpPlaylistVersion, refreshPlaylists]);

  const removeTrackFromPlaylist = useCallback(async (playlistId, trackId) => {
    const result = await apiRemoveTrackFromPlaylist(authorizedFetch, playlistId, trackId);
    if (result.ok) {
      bumpPlaylistVersion();
      await refreshPlaylists();
      return { ok: true, result };
    }
    return { ok: false, result };
  }, [authorizedFetch, bumpPlaylistVersion, refreshPlaylists]);

  return (
    <MusicContext.Provider
      value={{
        favorites,
        toggleFavorite,
        isFavorite,
        genres,
        isLoadingGenres,
        genresError,
        refreshGenres,
        trendingTracks,
        isLoadingTrending,
        trendingError,
        refreshTrending,
        playlists,
        isLoadingPlaylists,
        playlistsError,
        playlistVersion,
        bumpPlaylistVersion,
        refreshPlaylists,
        createPlaylist,
        updatePlaylist,
        addTrackToPlaylist,
        removeTrackFromPlaylist,
        deletePlaylist,
      }}
    >
      {children}
    </MusicContext.Provider>
  );
};

export const useMusic = () => useContext(MusicContext);
