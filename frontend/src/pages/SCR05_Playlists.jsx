import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  FolderHeart,
  Heart,
  Play,
  Pause,
  Shuffle,
  Plus,
  Trash2,
  Pencil,
  ArrowUp,
  ArrowDown,
  Music,
  X,
  Loader2,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { useAudioPlayer } from '../contexts/AudioPlayerContext';
import { useMusic } from '../contexts/MusicContext';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchPlaylistDetail,
  reorderPlaylistTracks,
} from '../api/services/playlists';
import { DEFAULT_COVER_PATH, fetchTrackDetail, normalizeApiTrack } from '../api/services/tracks';
import { PlaylistCover, extractPlaylistCoverImages } from '../components/common/PlaylistCover';
import { ROUTES, buildPath } from '../router/routes';
import { SoundwaveBars } from '../components/common/SoundwaveOverlay';

function validatePlaylistInput(title, description) {
  const trimmedTitle = typeof title === 'string' ? title.trim() : '';
  const titleLen = [...trimmedTitle].length;
  if (titleLen === 0) {
    return { error: 'Tên danh sách phát là bắt buộc.' };
  }
  if (titleLen > 100) {
    return { error: 'Tên danh sách phát tối đa 100 ký tự.' };
  }

  const trimmedDescription = typeof description === 'string' ? description.trim() : '';
  if ([...trimmedDescription].length > 5000) {
    return { error: 'Mô tả tối đa 5.000 ký tự.' };
  }

  return {
    error: '',
    title: trimmedTitle,
    description: trimmedDescription || null,
  };
}

function formatApiError(result, fallbackMessage) {
  if (!result) return fallbackMessage;
  if (result.status === 0) return 'Không kết nối được máy chủ. Vui lòng thử lại.';
  if (result.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (result.status === 403) return result.error?.message || 'Bạn không có quyền thực hiện thao tác này.';
  if (result.status === 404) return result.error?.message || 'Playlist hoặc tác phẩm không tồn tại.';
  if (result.status === 409) return result.error?.message || 'Dữ liệu playlist đã thay đổi. Đã tải lại từ máy chủ.';
  if (result.status === 503) return 'Dịch vụ tạm thời gián đoạn. Vui lòng thử lại sau.';
  return result.error?.message || fallbackMessage;
}

export const SCR05_Playlists = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isFavoritesTab = searchParams.get('tab') === 'favorites';
  const { currentTrack, isPlaying, playTrack, togglePlay, formatTime } = useAudioPlayer();
  const {
    favorites,
    toggleFavorite,
    removeFavorites,
    playlists,
    isLoadingPlaylists,
    playlistsError,
    playlistVersion,
    refreshPlaylists,
    createPlaylist,
    updatePlaylist,
    removeTrackFromPlaylist,
    deletePlaylist,
  } = useMusic();
  const { currentUser, authorizedFetch, openModal, showToast } = useAuth();

  const [selectedPlaylistId, setSelectedPlaylistId] = useState(null);
  const [activePlaylist, setActivePlaylist] = useState(null);
  const [playlistTracks, setPlaylistTracks] = useState([]);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailErrorStatus, setDetailErrorStatus] = useState(0);
  const [orderNotice, setOrderNotice] = useState('');
  const [detailRefreshKey, setDetailRefreshKey] = useState(0);
  const [playlistCoversById, setPlaylistCoversById] = useState({});

  // Favorites state
  const [favoriteTracks, setFavoriteTracks] = useState([]);
  const [isLoadingFavorites, setIsLoadingFavorites] = useState(false);
  const [favoritesError, setFavoritesError] = useState('');
  const [favoritesRefreshKey, setFavoritesRefreshKey] = useState(0);
  const favoriteCacheRef = useRef(new Map());

  // Create modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [createError, setCreateError] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Edit modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editError, setEditError] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  // Delete confirm modal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  // Track mutations
  const [removingTrackId, setRemovingTrackId] = useState(null);
  const [isReordering, setIsReordering] = useState(false);

  const prevUserIdRef = useRef(currentUser?.id ?? null);

  // Reset local state immediately when account changes or logs out
  useEffect(() => {
    const nextUserId = currentUser?.id ?? null;
    if (prevUserIdRef.current !== nextUserId) {
      prevUserIdRef.current = nextUserId;
      setSelectedPlaylistId(null);
      setActivePlaylist(null);
      setPlaylistTracks([]);
      setDetailError('');
      setDetailErrorStatus(0);
      setOrderNotice('');
      setShowCreateModal(false);
      setShowEditModal(false);
      setShowDeleteModal(false);
      setCreateError('');
      setEditError('');
      setDeleteError('');
      setIsCreating(false);
      setIsUpdating(false);
      setIsDeleting(false);
      setRemovingTrackId(null);
      setIsReordering(false);
      setFavoriteTracks([]);
      setFavoritesError('');
      setPlaylistCoversById({});
      favoriteCacheRef.current.clear();
    }
  }, [currentUser?.id]);

  // Keep selectedPlaylistId valid against current playlists list
  useEffect(() => {
    if (playlists.length === 0) {
      setSelectedPlaylistId(null);
      return;
    }
    if (!playlists.some((p) => p.id === selectedPlaylistId)) {
      setSelectedPlaylistId(playlists[0].id);
    }
  }, [playlists, selectedPlaylistId]);

  // Fetch active playlist detail (GET /api/playlists/:id)
  useEffect(() => {
    if (!currentUser || isFavoritesTab || !selectedPlaylistId) {
      setActivePlaylist(null);
      setPlaylistTracks([]);
      setDetailError('');
      setDetailErrorStatus(0);
      setIsLoadingDetail(false);
      return undefined;
    }

    let active = true;
    const controller = new AbortController();
    setIsLoadingDetail(true);
    setDetailError('');
    setDetailErrorStatus(0);

    fetchPlaylistDetail(authorizedFetch, selectedPlaylistId, { signal: controller.signal }).then((result) => {
      if (!active || controller.signal.aborted) return;
      if (result.ok && result.data) {
        const detail = result.data;
        setActivePlaylist(detail);
        const tracks = Array.isArray(detail.tracks)
          ? detail.tracks
            .map(normalizeApiTrack)
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
          : [];
        setPlaylistTracks(tracks);
        setPlaylistCoversById((prev) => ({
          ...prev,
          [detail.id]: extractPlaylistCoverImages(tracks),
        }));
      } else if (result.status !== 401) {
        setActivePlaylist(null);
        setPlaylistTracks([]);
        setDetailErrorStatus(result.status);
        setDetailError(
          result.status === 404
            ? 'Playlist không tồn tại hoặc đã bị xóa.'
            : formatApiError(result, 'Không thể tải chi tiết playlist.'),
        );
      }
      setIsLoadingDetail(false);
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [authorizedFetch, currentUser, isFavoritesTab, selectedPlaylistId, detailRefreshKey, playlistVersion]);

  // Fetch cover images for non-active playlists that have tracks
  useEffect(() => {
    if (!currentUser || isFavoritesTab || playlists.length === 0) return undefined;
    const targets = playlists.filter((pl) => (
      pl.id !== selectedPlaylistId
      && (pl.trackCount ?? 0) > 0
      && !Object.prototype.hasOwnProperty.call(playlistCoversById, pl.id)
    ));
    if (targets.length === 0) return undefined;

    let active = true;
    const controller = new AbortController();

    Promise.all(
      targets.map(async (pl) => ({
        id: pl.id,
        result: await fetchPlaylistDetail(authorizedFetch, pl.id, { signal: controller.signal }),
      })),
    ).then((responses) => {
      if (!active || controller.signal.aborted) return;
      const updates = {};
      responses.forEach(({ id, result }) => {
        if (result.ok && result.data) {
          const tracks = Array.isArray(result.data.tracks)
            ? result.data.tracks
              .map(normalizeApiTrack)
              .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
            : [];
          updates[id] = extractPlaylistCoverImages(tracks);
        }
      });
      if (Object.keys(updates).length > 0) {
        setPlaylistCoversById((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [authorizedFetch, currentUser, isFavoritesTab, playlists, selectedPlaylistId, playlistCoversById]);

  // Fetch favorite tracks metadata when viewing the Favorites tab
  useEffect(() => {
    if (!currentUser || !isFavoritesTab) {
      return undefined;
    }

    const orderedIds = [...favorites].reverse();
    if (orderedIds.length === 0) {
      setFavoriteTracks([]);
      setFavoritesError('');
      setIsLoadingFavorites(false);
      return undefined;
    }

    const missingIds = orderedIds.filter((id) => !favoriteCacheRef.current.has(id));
    if (missingIds.length === 0) {
      const unavailableIds = orderedIds.filter((id) => favoriteCacheRef.current.get(id) === null);
      if (unavailableIds.length > 0) {
        removeFavorites(unavailableIds);
      }
      const nextTracks = orderedIds
        .map((id) => favoriteCacheRef.current.get(id))
        .filter(Boolean);
      setFavoriteTracks(nextTracks);
      setFavoritesError('');
      setIsLoadingFavorites(false);
      return undefined;
    }

    let active = true;
    const controller = new AbortController();
    setIsLoadingFavorites(true);
    setFavoritesError('');

    Promise.all(
      missingIds.map(async (id) => {
        const result = await fetchTrackDetail(id, { signal: controller.signal });
        return { id, result };
      }),
    ).then((responses) => {
      if (!active || controller.signal.aborted) return;

      let fatalErrorResult = null;
      const unavailableIds = [];
      responses.forEach(({ id, result }) => {
        if (result.ok && result.data) {
          favoriteCacheRef.current.set(id, normalizeApiTrack(result.data));
        } else if (result.status === 404) {
          favoriteCacheRef.current.set(id, null);
          unavailableIds.push(id);
        } else if (!fatalErrorResult) {
          fatalErrorResult = result;
        }
      });

      if (unavailableIds.length > 0) {
        removeFavorites(unavailableIds);
      }

      const nextTracks = orderedIds
        .map((id) => favoriteCacheRef.current.get(id))
        .filter(Boolean);
      setFavoriteTracks(nextTracks);

      if (fatalErrorResult && nextTracks.length === 0) {
        setFavoritesError(formatApiError(fatalErrorResult, 'Không thể tải danh sách bài hát yêu thích.'));
      } else {
        setFavoritesError('');
      }
      setIsLoadingFavorites(false);
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [currentUser, isFavoritesTab, favorites, favoritesRefreshKey, removeFavorites]);

  if (!currentUser) {
    return (
      <div className="py-20 text-center space-y-4 max-w-md mx-auto">
        <FolderHeart className="w-16 h-16 text-gray-600 mx-auto" />
        <h2 className="text-xl font-bold text-white">Yêu cầu đăng nhập</h2>
        <p className="text-xs text-gray-400">
          Vui lòng đăng nhập để xem và quản lý các danh sách phát cá nhân của bạn.
        </p>
        <button
          type="button"
          onClick={() => openModal('login')}
          className="px-6 py-2.5 rounded-xl bg-[#2fd17b] hover:bg-[#28b86c] text-black font-extrabold text-xs transition-colors"
        >
          Đăng nhập ngay
        </button>
      </div>
    );
  }

  const totalDuration = playlistTracks.reduce((acc, t) => acc + (t.duration || 0), 0);
  const displayTrackCount = activePlaylist?.trackCount ?? playlistTracks.length;
  const favoritesTotalDuration = favoriteTracks.reduce((acc, t) => acc + (t.duration || 0), 0);

  const handlePlayAll = (shuffle = false) => {
    if (!playlistTracks.length) return;
    const list = [...playlistTracks];
    if (shuffle) list.sort(() => Math.random() - 0.5);
    playTrack(list[0], list);
  };

  const handlePlayAllFavorites = (shuffle = false) => {
    if (!favoriteTracks.length) return;
    const list = [...favoriteTracks];
    if (shuffle) list.sort(() => Math.random() - 0.5);
    playTrack(list[0], list);
  };

  const handleSwitchTab = (tab) => {
    if (tab === 'favorites') {
      setSearchParams({ tab: 'favorites' });
    } else {
      setSearchParams({});
    }
  };

  const handleRetryFavorites = () => {
    favoriteCacheRef.current.clear();
    setFavoritesRefreshKey((key) => key + 1);
  };

  const handleCreateNew = async (e) => {
    e.preventDefault();
    if (isCreating) return;
    const validated = validatePlaylistInput(newTitle, newDesc);
    if (validated.error) {
      setCreateError(validated.error);
      return;
    }

    setIsCreating(true);
    setCreateError('');
    const created = await createPlaylist({
      title: validated.title,
      description: validated.description,
    });
    setIsCreating(false);

    if (!created.ok) {
      setCreateError(formatApiError(created.result, 'Không thể tạo playlist lúc này.'));
      return;
    }

    setSelectedPlaylistId(created.playlist.id);
    setOrderNotice('');
    setShowCreateModal(false);
    setNewTitle('');
    setNewDesc('');
    showToast(`Đã tạo playlist "${created.playlist.title}" thành công!`, 'success');
  };

  const openEditModal = () => {
    if (!activePlaylist) return;
    setEditTitle(activePlaylist.title || '');
    setEditDesc(activePlaylist.description || '');
    setEditError('');
    setShowEditModal(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!activePlaylist || isUpdating) return;
    const validated = validatePlaylistInput(editTitle, editDesc);
    if (validated.error) {
      setEditError(validated.error);
      return;
    }

    setIsUpdating(true);
    setEditError('');
    const updated = await updatePlaylist(activePlaylist.id, {
      title: validated.title,
      description: validated.description,
    });
    setIsUpdating(false);

    if (!updated.ok) {
      setEditError(formatApiError(updated.result, 'Không thể cập nhật playlist lúc này.'));
      if (updated.result?.status === 404) {
        await refreshPlaylists();
      }
      return;
    }

    setActivePlaylist((prev) => (prev ? { ...prev, ...updated.playlist } : updated.playlist));
    setShowEditModal(false);
    showToast(`Đã cập nhật playlist "${updated.playlist.title}".`, 'success');
  };

  const handleConfirmDelete = async () => {
    if (!activePlaylist || isDeleting) return;
    const deletingId = activePlaylist.id;
    const deletingTitle = activePlaylist.title;

    setIsDeleting(true);
    setDeleteError('');
    const result = await deletePlaylist(deletingId);
    setIsDeleting(false);

    if (result.ok) {
      setShowDeleteModal(false);
      setActivePlaylist(null);
      setPlaylistTracks([]);
      setOrderNotice('');
      const remaining = playlists.filter((p) => p.id !== deletingId);
      setSelectedPlaylistId(remaining[0]?.id || null);
      showToast(`Đã xóa playlist "${deletingTitle}".`, 'info');
    } else {
      setDeleteError(formatApiError(result.result, 'Không thể xóa playlist lúc này.'));
      if (result.result?.status === 404) {
        await refreshPlaylists();
      }
    }
  };

  const handleRemoveTrack = async (track) => {
    if (!activePlaylist || removingTrackId !== null || isReordering) return;
    setRemovingTrackId(track.id);
    setOrderNotice('');

    const result = await removeTrackFromPlaylist(activePlaylist.id, track.id);
    setRemovingTrackId(null);

    if (result.ok) {
      // Sync detail & trackCount from backend rather than decrementing locally
      setDetailRefreshKey((key) => key + 1);
      showToast(`Đã gỡ "${track.title}" khỏi playlist.`, 'info');
    } else {
      showToast(formatApiError(result.result, 'Không thể gỡ bài hát khỏi playlist.'), 'error');
      if (result.result?.status === 404) {
        setDetailRefreshKey((key) => key + 1);
        await refreshPlaylists();
      }
    }
  };

  const handleMoveTrack = async (index, direction) => {
    if (!activePlaylist || isReordering || removingTrackId !== null) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= playlistTracks.length) return;

    const reordered = [...playlistTracks];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    const trackIds = reordered.map((item) => Number(item.id));
    setIsReordering(true);
    setOrderNotice('');

    const result = await reorderPlaylistTracks(authorizedFetch, activePlaylist.id, trackIds);
    setIsReordering(false);

    if (result.ok && Array.isArray(result.data?.trackIds)) {
      const byId = new Map(reordered.map((item) => [Number(item.id), item]));
      const orderedTracks = result.data.trackIds
        .map((id, idx) => {
          const item = byId.get(Number(id));
          return item ? { ...item, sortOrder: idx + 1 } : null;
        })
        .filter(Boolean);
      setPlaylistTracks(orderedTracks);
      showToast('Đã cập nhật thứ tự phát.', 'success');
      return;
    }

    if (result.status === 409) {
      const notice = 'Danh sách tác phẩm trong playlist đã thay đổi trên máy chủ. Đã tải lại dữ liệu mới nhất.';
      setOrderNotice(notice);
      showToast(notice, 'error');
      setDetailRefreshKey((key) => key + 1);
      await refreshPlaylists();
      return;
    }

    if (result.status !== 401) {
      showToast(formatApiError(result, 'Không thể cập nhật thứ tự playlist.'), 'error');
      if (result.status === 404) {
        setDetailRefreshKey((key) => key + 1);
        await refreshPlaylists();
      }
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Library Category Tabs */}
      <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-[#141720] border border-[#242938]">
        <button
          type="button"
          onClick={() => handleSwitchTab('playlists')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            !isFavoritesTab
              ? 'bg-[#2fd17b] text-black'
              : 'text-gray-400 hover:text-white hover:bg-[#1d2230]'
          }`}
        >
          <FolderHeart className="w-4 h-4" />
          <span>Playlist cá nhân</span>
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
              !isFavoritesTab ? 'bg-black/20 text-black' : 'bg-[#202636] text-gray-400'
            }`}
          >
            {playlists.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchTab('favorites')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            isFavoritesTab
              ? 'bg-rose-500 text-white'
              : 'text-gray-400 hover:text-white hover:bg-[#1d2230]'
          }`}
        >
          <Heart className={`w-4 h-4 ${isFavoritesTab ? 'fill-current' : ''}`} />
          <span>Bài hát yêu thích</span>
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
              isFavoritesTab ? 'bg-white/20 text-white' : 'bg-[#202636] text-gray-400'
            }`}
          >
            {favorites.length}
          </span>
        </button>
      </div>

      {isFavoritesTab ? (
        <>
          {/* Favorites Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
                <Heart className="w-6 h-6 text-rose-500 fill-rose-500" />
                <span>Bài Hát Yêu Thích</span>
              </h1>
              <p className="text-xs text-gray-400 mt-0.5">
                Danh sách bài hát và tập podcast bạn đã yêu thích
              </p>
            </div>
          </div>

          {favorites.length === 0 ? (
            <div className="py-20 text-center space-y-4 bg-[#141720] border border-[#212634] rounded-3xl">
              <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mx-auto">
                <Heart className="w-8 h-8 text-rose-400" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-white">Chưa có bài hát hoặc audio yêu thích nào</p>
                <p className="text-xs text-gray-400 max-w-sm mx-auto">
                  Nhấn biểu tượng trái tim trên bài hát hoặc podcast bất kỳ để lưu vào danh sách yêu thích của bạn.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate(ROUTES.HOME)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2fd17b] hover:bg-[#28b86c] text-black font-extrabold text-xs transition-colors"
              >
                Khám phá ngay
              </button>
            </div>
          ) : isLoadingFavorites && favoriteTracks.length === 0 ? (
            <div className="py-20 flex items-center justify-center gap-2 text-xs text-gray-400">
              <Loader2 className="w-4 h-4 animate-spin text-rose-400" />
              <span>Đang tải danh sách bài hát yêu thích...</span>
            </div>
          ) : favoritesError && favoriteTracks.length === 0 ? (
            <div className="py-16 text-center space-y-3 bg-[#141720] border border-[#212634] rounded-3xl">
              <AlertCircle className="w-8 h-8 mx-auto text-rose-400" />
              <p className="text-xs text-rose-300">{favoritesError}</p>
              <button
                type="button"
                onClick={handleRetryFavorites}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#242938] hover:bg-[#30384a] text-xs text-white"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Thử lại</span>
              </button>
            </div>
          ) : (
            <>
              {/* Favorites Hero Card */}
              <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6 bg-[#151822] border border-[#242938] rounded-3xl p-6">
                <div className="w-36 h-36 rounded-2xl bg-[#2a1720] flex items-center justify-center border border-rose-500/30 flex-shrink-0">
                  <Heart className="w-16 h-16 text-white fill-white" />
                </div>

                <div className="flex-1 space-y-2 min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-rose-300 bg-rose-500/15 px-2.5 py-0.5 rounded-full border border-rose-500/30">
                    BÀI HÁT YÊU THÍCH
                  </span>
                  <h2 className="text-2xl font-extrabold text-white tracking-tight">Đã thả tim</h2>
                  <p className="text-xs text-gray-400">
                    Tách biệt khỏi playlist cá nhân — chỉ gồm các bài hát và audio bạn nhấn thả tim.
                  </p>

                  <div className="flex items-center gap-3 text-xs text-gray-400 pt-1">
                    <span>{currentUser.username}</span>
                    <span>•</span>
                    <span>{favoriteTracks.length} tác phẩm</span>
                    <span>•</span>
                    <span>{Math.floor(favoritesTotalDuration / 60)} phút</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-3">
                    <button
                      type="button"
                      onClick={() => handlePlayAllFavorites(false)}
                      disabled={favoriteTracks.length === 0}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-white font-extrabold text-xs transition-all"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>Phát tất cả</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePlayAllFavorites(true)}
                      disabled={favoriteTracks.length === 0}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1d2230] hover:bg-[#252b3d] border border-[#282f42] disabled:opacity-50 text-gray-300 font-semibold text-xs transition-colors"
                    >
                      <Shuffle className="w-4 h-4" />
                      <span>Xáo trộn</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Favorites Tracks Table */}
              <div className="bg-[#141720] border border-[#212634] rounded-2xl overflow-hidden">
                <div className="grid grid-cols-12 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-gray-500 border-b border-[#1f2433]">
                  <span className="col-span-1 text-center">#</span>
                  <span className="col-span-6 sm:col-span-5">Tác phẩm</span>
                  <span className="hidden sm:block sm:col-span-2">Loại</span>
                  <span className="col-span-5 sm:col-span-4 text-right">Thời lượng / Thao tác</span>
                </div>

                {favoriteTracks.length === 0 ? (
                  <div className="py-16 text-center text-gray-500 text-xs space-y-2">
                    <Heart className="w-8 h-8 mx-auto text-gray-600" />
                    <p>Không còn tác phẩm khả dụng trong danh sách yêu thích.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#1b202c]">
                    {favoriteTracks.map((track, idx) => {
                      const isCurrent = currentTrack?.id === track.id;
                      const isItemPlaying = isCurrent && isPlaying;
                      const isPodcast = track.track_type === 'podcast';

                      return (
                        <div
                          key={track.id}
                          className={`grid grid-cols-12 items-center px-5 py-3 hover:bg-[#1a1e29] transition-colors group
                            ${isCurrent ? 'bg-[#525252]/40' : ''}`}
                        >
                          <div className="col-span-1 flex items-center justify-center">
                            <button
                              type="button"
                              onClick={() => {
                                if (isCurrent) togglePlay();
                                else playTrack(track, favoriteTracks);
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

                          <div className="col-span-6 sm:col-span-5 flex items-center gap-3 overflow-hidden pr-2">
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
                                className={`text-xs font-bold truncate cursor-pointer hover:underline ${isCurrent ? 'text-[#2fd17b]' : 'text-white'}`}
                              >
                                {track.title}
                              </p>
                              <p className="text-[11px] text-gray-400 truncate">{track.artist_name}</p>
                            </div>
                          </div>

                          <div className="hidden sm:flex sm:col-span-2 items-center text-[11px]">
                            <span
                              className={`px-2 py-0.5 rounded font-semibold border ${
                                isPodcast
                                  ? 'text-purple-300 bg-purple-950/60 border-purple-500/20'
                                  : 'text-[#2fd17b] bg-[#142e22] border-[#2fd17b]/25'
                              }`}
                            >
                              {isPodcast ? 'Podcast' : 'Bài hát'}
                            </span>
                          </div>

                          <div className="col-span-5 sm:col-span-4 flex items-center justify-end gap-1.5 sm:gap-2 text-xs text-gray-400 whitespace-nowrap">
                            <span className="font-mono text-[11px] mr-1">{formatTime(track.duration)}</span>

                            <button
                              type="button"
                              onClick={() => openModal('add-to-playlist', track)}
                              className="p-1.5 rounded-lg hover:bg-[#242938] text-gray-400 hover:text-[#2fd17b] transition-colors"
                              title="Thêm vào playlist"
                              aria-label={`Thêm ${track.title} vào playlist`}
                            >
                              <Plus className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                toggleFavorite(track.id);
                                showToast(`Đã bỏ thích "${track.title}".`, 'info');
                              }}
                              className="p-1.5 rounded-lg hover:bg-rose-950/40 text-rose-500 hover:text-rose-400 transition-colors"
                              title="Bỏ khỏi yêu thích"
                              aria-label={`Bỏ thích ${track.title}`}
                            >
                              <Heart className="w-4 h-4 fill-rose-500" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </>
      ) : (
        <>
          {/* Playlists Management Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
                <FolderHeart className="w-6 h-6 text-[#2fd17b]" />
                <span>Thư Viện Playlist Cá Nhân</span>
              </h1>
              <p className="text-xs text-gray-400 mt-0.5">Tạo và tùy biến không gian âm nhạc theo sở thích riêng</p>
            </div>

            <button
              type="button"
              onClick={() => {
                setCreateError('');
                setShowCreateModal(true);
              }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2fd17b] hover:bg-[#28b86c] text-black font-extrabold text-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo Playlist Mới</span>
            </button>
          </div>

      {/* Playlist Horizontal Tabs / Selector */}
      {isLoadingPlaylists && playlists.length === 0 ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-gray-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
          <span>Đang tải danh sách playlist...</span>
        </div>
      ) : playlistsError && playlists.length === 0 ? (
        <div className="py-10 text-center space-y-3">
          <p className="text-xs text-rose-300">{playlistsError}</p>
          <button
            type="button"
            onClick={() => refreshPlaylists()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#242938] hover:bg-[#30384a] text-xs text-white"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Thử lại</span>
          </button>
        </div>
      ) : playlists.length === 0 ? (
        <div className="py-16 text-center text-gray-500 text-xs space-y-2">
          <FolderHeart className="w-8 h-8 mx-auto text-gray-600" />
          <p>Bạn chưa có playlist nào. Hãy tạo playlist mới để bắt đầu lưu bài hát.</p>
        </div>
      ) : (
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
          {playlists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() => {
                setOrderNotice('');
                setSelectedPlaylistId(pl.id);
              }}
              className={`flex items-center gap-2.5 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border
                ${selectedPlaylistId === pl.id
                  ? 'bg-[#525252] border-[#686868] text-white'
                  : 'bg-[#161922] border-[#242938] text-gray-300 hover:bg-[#1f2433]'}`}
            >
              <PlaylistCover
                playlist={pl}
                coverImages={
                  pl.id === activePlaylist?.id
                    ? extractPlaylistCoverImages(playlistTracks)
                    : (playlistCoversById[pl.id] || [])
                }
                className="w-5 h-5 rounded-md"
                iconClassName="w-3 h-3"
              />
              <span>{pl.title}</span>
              <span className="text-[10px] text-gray-400 font-mono">({pl.trackCount ?? 0})</span>
            </button>
          ))}
        </div>
      )}

      {isLoadingDetail ? (
        <div className="py-20 flex items-center justify-center gap-2 text-xs text-gray-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
          <span>Đang tải chi tiết playlist...</span>
        </div>
      ) : detailError ? (
        <div className="py-16 text-center space-y-3">
          <AlertCircle className="w-8 h-8 mx-auto text-rose-400" />
          <p className="text-xs text-rose-300">{detailError}</p>
          <div className="flex items-center justify-center gap-2">
            {detailErrorStatus !== 404 && (
              <button
                type="button"
                onClick={() => setDetailRefreshKey((key) => key + 1)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#242938] hover:bg-[#30384a] text-xs text-white"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Thử lại</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => refreshPlaylists()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1d2230] hover:bg-[#252b3d] text-xs text-gray-300"
            >
              <span>Làm mới danh sách</span>
            </button>
          </div>
        </div>
      ) : activePlaylist ? (
        <>
          {/* Active Playlist Hero Card */}
          <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6 bg-[#151822] border border-[#242938] rounded-3xl p-6 relative overflow-hidden">
            <PlaylistCover
              playlist={activePlaylist}
              coverImages={extractPlaylistCoverImages(playlistTracks)}
              className="w-36 h-36 rounded-2xl border border-[#2a3040]"
              iconClassName="w-14 h-14"
            />

            <div className="flex-1 space-y-2 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#2fd17b] bg-[#142e22] px-2.5 py-0.5 rounded-full border border-[#2fd17b]/30">
                PLAYLIST CÁ NHÂN
              </span>
              <h2 className="text-2xl font-extrabold text-white tracking-tight break-words">{activePlaylist.title}</h2>
              <p className="text-xs text-gray-400 line-clamp-3">
                {activePlaylist.description || 'Chưa có mô tả.'}
              </p>

              <div className="flex items-center gap-3 text-xs text-gray-400 pt-1">
                <span>{currentUser.username}</span>
                <span>•</span>
                <span>{displayTrackCount} tác phẩm</span>
                <span>•</span>
                <span>{Math.floor(totalDuration / 60)} phút</span>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => handlePlayAll(false)}
                  disabled={playlistTracks.length === 0}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2fd17b] hover:bg-[#28b86c] disabled:opacity-50 text-black font-extrabold text-xs transition-colors"
                >
                  <Play className="w-4 h-4 fill-black" />
                  <span>Phát tất cả</span>
                </button>

                <button
                  type="button"
                  onClick={() => handlePlayAll(true)}
                  disabled={playlistTracks.length === 0}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1d2230] hover:bg-[#252b3d] border border-[#282f42] disabled:opacity-50 text-gray-300 font-semibold text-xs transition-colors"
                >
                  <Shuffle className="w-4 h-4" />
                  <span>Xáo trộn</span>
                </button>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={openEditModal}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1d2230] hover:bg-[#252b3d] border border-[#282f42] text-gray-300 hover:text-white text-xs font-semibold transition-colors"
                    title="Chỉnh sửa tên và mô tả"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Chỉnh sửa</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDeleteError('');
                      setShowDeleteModal(true);
                    }}
                    disabled={isDeleting}
                    className="p-2.5 rounded-xl hover:bg-rose-950/40 text-gray-400 hover:text-rose-400 disabled:opacity-50 transition-colors"
                    title="Xóa danh sách phát này"
                    aria-label="Xóa danh sách phát"
                  >
                    {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {orderNotice && (
            <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{orderNotice}</span>
            </div>
          )}

          {/* Playlist Tracks Table */}
          <div className="bg-[#141720] border border-[#212634] rounded-2xl overflow-hidden">
            <div className="grid grid-cols-12 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-gray-500 border-b border-[#1f2433]">
              <span className="col-span-1 text-center">#</span>
              <span className="col-span-6 sm:col-span-5">Tác phẩm</span>
              <span className="hidden sm:block sm:col-span-2">Loại</span>
              <span className="col-span-5 sm:col-span-4 text-right">Thứ tự / Gỡ</span>
            </div>

            {playlistTracks.length === 0 ? (
              <div className="py-16 text-center text-gray-500 text-xs space-y-2">
                <Music className="w-8 h-8 mx-auto text-gray-600" />
                <p>Danh sách phát này chưa có tác phẩm nào.</p>
                <button
                  type="button"
                  onClick={() => navigate(ROUTES.HOME)}
                  className="text-[#2fd17b] hover:underline font-semibold"
                >
                  Khám phá tác phẩm để thêm vào
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#1b202c]">
                {playlistTracks.map((track, idx) => {
                  const isCurrent = currentTrack?.id === track.id;
                  const isItemPlaying = isCurrent && isPlaying;
                  const isRemoving = removingTrackId === track.id;
                  const isPodcast = track.track_type === 'podcast';

                  return (
                    <div
                      key={track.id}
                      className={`grid grid-cols-12 items-center px-5 py-3 hover:bg-[#1a1e29] transition-colors group
                        ${isCurrent ? 'bg-[#525252]/40' : ''}`}
                    >
                      <div className="col-span-1 flex items-center justify-center">
                        <button
                          type="button"
                          onClick={() => {
                            if (isCurrent) togglePlay();
                            else playTrack(track, playlistTracks);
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

                      <div className="col-span-6 sm:col-span-5 flex items-center gap-3 overflow-hidden pr-2">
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
                            className={`text-xs font-bold truncate cursor-pointer hover:underline ${isCurrent ? 'text-[#2fd17b]' : 'text-white'}`}
                          >
                            {track.title}
                          </p>
                          <p className="text-[11px] text-gray-400 truncate">{track.artist_name}</p>
                        </div>
                      </div>

                      <div className="hidden sm:flex sm:col-span-2 items-center text-[11px]">
                        <span
                          className={`px-2 py-0.5 rounded font-semibold border ${
                            isPodcast
                              ? 'text-purple-300 bg-purple-950/60 border-purple-500/20'
                              : 'text-[#2fd17b] bg-[#142e22] border-[#2fd17b]/25'
                          }`}
                        >
                          {isPodcast ? 'Podcast' : 'Bài hát'}
                        </span>
                      </div>

                      <div className="col-span-5 sm:col-span-4 flex items-center justify-end gap-1.5 sm:gap-2 text-xs text-gray-400 whitespace-nowrap">
                        <span className="font-mono text-[11px] mr-1">{formatTime(track.duration)}</span>

                        <button
                          type="button"
                          onClick={() => handleMoveTrack(idx, -1)}
                          disabled={idx === 0 || isReordering || removingTrackId !== null}
                          className="p-1.5 rounded-lg hover:bg-[#242938] text-gray-400 hover:text-white disabled:opacity-30 transition-colors"
                          title="Di chuyển lên"
                          aria-label={`Di chuyển ${track.title} lên`}
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleMoveTrack(idx, 1)}
                          disabled={idx === playlistTracks.length - 1 || isReordering || removingTrackId !== null}
                          className="p-1.5 rounded-lg hover:bg-[#242938] text-gray-400 hover:text-white disabled:opacity-30 transition-colors"
                          title="Di chuyển xuống"
                          aria-label={`Di chuyển ${track.title} xuống`}
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveTrack(track)}
                          disabled={removingTrackId !== null || isReordering}
                          className="p-1.5 rounded-lg hover:bg-rose-950/40 hover:text-rose-400 text-gray-500 disabled:opacity-50 transition-colors"
                          title="Gỡ khỏi playlist"
                          aria-label={`Gỡ ${track.title} khỏi playlist`}
                        >
                          {isRemoving ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      ) : playlists.length > 0 ? (
        <div className="py-20 text-center text-gray-500">
          Chưa có playlist nào được chọn.
        </div>
      ) : null}
        </>
      )}

      {/* Create Playlist Modal Dialog */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#161922] border border-[#272d3e] rounded-3xl p-6 max-w-md w-full relative">
            <div className="flex items-center justify-between pb-3 border-b border-[#212635]">
              <h3 className="text-base font-bold text-white">Tạo Danh Sách Phát Mới</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                disabled={isCreating}
                className="p-1.5 rounded-full hover:bg-[#222736] text-gray-400 hover:text-white disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateNew} className="space-y-4 pt-4">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">Tên danh sách phát *</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => {
                    setNewTitle(e.target.value);
                    if (createError) setCreateError('');
                  }}
                  maxLength={100}
                  placeholder="Ví dụ: Nhạc Làm Việc Ban Đêm"
                  required
                  autoFocus
                  disabled={isCreating}
                  className="w-full bg-[#1b1f2b] border border-[#272d3e] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#2fd17b] disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">Mô tả ngắn</label>
                <textarea
                  value={newDesc}
                  onChange={(e) => {
                    setNewDesc(e.target.value);
                    if (createError) setCreateError('');
                  }}
                  maxLength={5000}
                  placeholder="Ghi chú về thể loại hoặc cảm xúc của playlist..."
                  rows={3}
                  disabled={isCreating}
                  className="w-full bg-[#1b1f2b] border border-[#272d3e] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#2fd17b] disabled:opacity-60"
                />
              </div>

              {createError && (
                <p className="text-xs text-rose-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{createError}</span>
                </p>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  disabled={isCreating}
                  className="flex-1 py-2.5 rounded-xl bg-[#202534] disabled:opacity-50 text-xs font-bold text-gray-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="flex-1 py-2.5 rounded-xl bg-[#2fd17b] hover:bg-[#28b86c] disabled:opacity-50 text-xs font-extrabold text-black inline-flex items-center justify-center gap-1.5"
                >
                  {isCreating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Tạo Playlist</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Playlist Modal Dialog */}
      {showEditModal && activePlaylist && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#161922] border border-[#272d3e] rounded-3xl p-6 max-w-md w-full relative">
            <div className="flex items-center justify-between pb-3 border-b border-[#212635]">
              <h3 className="text-base font-bold text-white">Chỉnh Sửa Playlist</h3>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                disabled={isUpdating}
                className="p-1.5 rounded-full hover:bg-[#222736] text-gray-400 hover:text-white disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 pt-4">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">Tên danh sách phát *</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => {
                    setEditTitle(e.target.value);
                    if (editError) setEditError('');
                  }}
                  maxLength={100}
                  required
                  autoFocus
                  disabled={isUpdating}
                  className="w-full bg-[#1b1f2b] border border-[#272d3e] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#2fd17b] disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">Mô tả ngắn</label>
                <textarea
                  value={editDesc}
                  onChange={(e) => {
                    setEditDesc(e.target.value);
                    if (editError) setEditError('');
                  }}
                  maxLength={5000}
                  placeholder="Để trống nếu muốn xóa mô tả..."
                  rows={3}
                  disabled={isUpdating}
                  className="w-full bg-[#1b1f2b] border border-[#272d3e] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#2fd17b] disabled:opacity-60"
                />
              </div>

              {editError && (
                <p className="text-xs text-rose-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{editError}</span>
                </p>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  disabled={isUpdating}
                  className="flex-1 py-2.5 rounded-xl bg-[#202534] disabled:opacity-50 text-xs font-bold text-gray-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="flex-1 py-2.5 rounded-xl bg-[#2fd17b] hover:bg-[#28b86c] disabled:opacity-50 text-xs font-extrabold text-black inline-flex items-center justify-center gap-1.5"
                >
                  {isUpdating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Lưu thay đổi</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Playlist Confirmation Modal */}
      {showDeleteModal && activePlaylist && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#161922] border border-[#272d3e] rounded-3xl p-6 max-w-sm w-full space-y-4">
            <h3 className="text-base font-bold text-white">Xác nhận xóa playlist</h3>
            <p className="text-xs text-gray-400 leading-relaxed">
              Bạn có chắc muốn xóa playlist <strong className="text-white">"{activePlaylist.title}"</strong>?
              Các tác phẩm bên trong vẫn được giữ lại trên hệ thống.
            </p>

            {deleteError && (
              <p className="text-xs text-rose-400 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{deleteError}</span>
              </p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={isDeleting}
                className="flex-1 py-2.5 rounded-xl bg-[#202534] disabled:opacity-50 text-xs font-bold text-gray-300"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5"
              >
                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Xóa playlist</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
