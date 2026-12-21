import React, { useEffect, useRef, useState } from 'react';
import { X, Plus, Check, FolderHeart, Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useMusic } from '../../contexts/MusicContext';
import { fetchPlaylistDetail } from '../../api/services/playlists';
import { PlaylistCover, extractPlaylistCoverImages } from './PlaylistCover';

export const AddToPlaylistModal = () => {
  const { activeModal, modalPayload, closeModal, currentUser, openModal, authorizedFetch, showToast } = useAuth();
  const {
    playlists,
    isLoadingPlaylists,
    playlistsError,
    refreshPlaylists,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    createPlaylist,
  } = useMusic();
  const [newTitle, setNewTitle] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [pendingPlaylistId, setPendingPlaylistId] = useState(null);
  const [isCreating, setIsCreating] = useState(false);
  const [membership, setMembership] = useState({});
  const [playlistCovers, setPlaylistCovers] = useState({});
  const [isLoadingMembership, setIsLoadingMembership] = useState(false);
  const [membershipError, setMembershipError] = useState('');
  const [membershipRetryKey, setMembershipRetryKey] = useState(0);
  const membershipLoadedRef = useRef(false);

  const isOpen = activeModal === 'add-to-playlist' && Boolean(modalPayload);
  const track = modalPayload;

  useEffect(() => {
    if (isOpen) return;
    membershipLoadedRef.current = false;
    setNewTitle('');
    setShowCreateForm(false);
    setPendingPlaylistId(null);
    setIsCreating(false);
    setMembership({});
    setIsLoadingMembership(false);
    setMembershipError('');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !currentUser || isLoadingPlaylists || membershipLoadedRef.current) return undefined;
    membershipLoadedRef.current = true;

    if (playlists.length === 0) {
      setMembership({});
      setPlaylistCovers({});
      setIsLoadingMembership(false);
      setMembershipError('');
      return undefined;
    }

    let active = true;
    setIsLoadingMembership(true);
    setMembershipError('');

    (async () => {
      const results = await Promise.all(
        playlists.map(async (pl) => ({
          id: pl.id,
          result: await fetchPlaylistDetail(authorizedFetch, pl.id),
        })),
      );
      if (!active) return;

      const nextMembership = {};
      const nextCovers = {};
      let firstError = '';
      results.forEach(({ id, result }) => {
        if (result.ok && result.data) {
          const tracks = Array.isArray(result.data.tracks) ? result.data.tracks : [];
          nextMembership[id] = new Set(tracks.map((item) => Number(item.id)));
          nextCovers[id] = extractPlaylistCoverImages(tracks);
        } else if (!firstError && result.status !== 401) {
          firstError =
            result.status === 0
              ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
              : result.error?.message || 'Không thể kiểm tra thành viên playlist.';
        }
      });

      setMembership(nextMembership);
      setPlaylistCovers(nextCovers);
      setMembershipError(firstError);
      setIsLoadingMembership(false);
    })();

    return () => {
      active = false;
    };
  }, [authorizedFetch, currentUser, isLoadingPlaylists, isOpen, membershipRetryKey, playlists]);

  if (!isOpen) return null;

  if (!currentUser) {
    return (
      <div onClick={(event) => event.target === event.currentTarget && closeModal()} className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-[#181b24] border border-[#272d3d] rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#1e2330] flex items-center justify-center mx-auto text-yellow-400">
            <FolderHeart className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white">Yêu cầu đăng nhập</h3>
          <p className="text-xs text-gray-400">
            Vui lòng đăng nhập tài khoản Người nghe để lưu bài hát <strong className="text-white">"{track.title}"</strong> vào playlist cá nhân.
          </p>
          <div className="flex gap-2">
            <button
              onClick={closeModal}
              className="flex-1 py-2 rounded-xl bg-[#202534] hover:bg-[#282e3f] text-sm text-gray-300"
            >
              Hủy
            </button>
            <button
              onClick={() => openModal('login')}
              className="flex-1 py-2 rounded-xl bg-[#2fd17b] hover:bg-[#26b86b] text-sm text-black font-semibold"
            >
              Đăng nhập ngay
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isTrackInPlaylist = (playlistId) => Boolean(membership[playlistId]?.has(Number(track.id)));
  const isMutating = pendingPlaylistId !== null || isCreating;

  const handleToggle = async (playlist) => {
    if (isMutating || isLoadingMembership) return;
    const wasAdded = isTrackInPlaylist(playlist.id);
    setPendingPlaylistId(playlist.id);
    const result = wasAdded
      ? await removeTrackFromPlaylist(playlist.id, track.id)
      : await addTrackToPlaylist(playlist.id, track.id);
    setPendingPlaylistId(null);

    if (result.ok) {
      setMembership((prev) => {
        const nextSet = new Set(prev[playlist.id] || []);
        if (wasAdded) nextSet.delete(Number(track.id));
        else nextSet.add(Number(track.id));
        return { ...prev, [playlist.id]: nextSet };
      });
      showToast(
        wasAdded
          ? `Đã gỡ "${track.title}" khỏi "${playlist.title}"`
          : `Đã thêm "${track.title}" vào "${playlist.title}"`,
        wasAdded ? 'info' : 'success',
      );
      return;
    }

    showToast(
      result.result?.status === 0
        ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
        : result.result?.error?.message
          || (wasAdded ? 'Không thể gỡ bài hát khỏi playlist.' : 'Không thể thêm bài hát vào playlist.'),
      'error',
    );
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (isMutating) return;
    const title = newTitle.trim();
    if (!title) return;

    setIsCreating(true);
    const created = await createPlaylist({ title });
    if (!created.ok) {
      setIsCreating(false);
      showToast(
        created.result?.status === 0
          ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
          : created.result?.error?.message || 'Không thể tạo playlist lúc này.',
        'error',
      );
      return;
    }

    const playlist = created.playlist;
    const added = await addTrackToPlaylist(playlist.id, track.id);
    setIsCreating(false);

    setMembership((prev) => ({
      ...prev,
      [playlist.id]: added.ok ? new Set([Number(track.id)]) : new Set(),
    }));

    if (added.ok) {
      showToast(`Đã tạo playlist "${playlist.title}" và thêm bài hát!`, 'success');
    } else {
      showToast(
        `Đã tạo playlist "${playlist.title}" nhưng chưa thêm được bài hát. Hãy thử lại.`,
        'error',
      );
    }
    setNewTitle('');
    setShowCreateForm(false);
  };

  const handleRetryMembership = () => {
    membershipLoadedRef.current = false;
    setMembershipRetryKey((key) => key + 1);
  };

  const handleRetryPlaylists = async () => {
    membershipLoadedRef.current = false;
    await refreshPlaylists();
  };

  return (
    <div onClick={(event) => !showCreateForm && !isMutating && event.target === event.currentTarget && closeModal()} className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-[#161922] border border-[#272d3e] rounded-3xl p-6 max-w-md w-full shadow-2xl relative">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#212635]">
          <div className="flex items-center gap-3">
            <img
              src={track.cover_image_path}
              alt={track.title}
              className="w-11 h-11 rounded-xl object-cover border border-[#272d3e]"
            />
            <div>
              <h3 className="font-bold text-white text-sm line-clamp-1">Thêm vào Playlist</h3>
              <p className="text-xs text-gray-400 line-clamp-1">{track.title} • {track.artist_name}</p>
            </div>
          </div>
          <button
            onClick={closeModal}
            disabled={isMutating}
            className="p-1.5 rounded-full hover:bg-[#222736] text-gray-400 hover:text-white disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Playlists List */}
        <div className="py-4 space-y-2 max-h-60 overflow-y-auto">
          {isLoadingPlaylists || isLoadingMembership ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-gray-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
              <span>Đang tải danh sách playlist...</span>
            </div>
          ) : playlistsError ? (
            <div className="py-6 text-center space-y-3">
              <p className="text-xs text-rose-300">{playlistsError}</p>
              <button
                type="button"
                onClick={handleRetryPlaylists}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#242938] hover:bg-[#30384a] text-xs text-white"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Thử lại
              </button>
            </div>
          ) : membershipError ? (
            <div className="py-6 text-center space-y-3">
              <p className="text-xs text-rose-300">{membershipError}</p>
              <button
                type="button"
                onClick={handleRetryMembership}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#242938] hover:bg-[#30384a] text-xs text-white"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Thử lại
              </button>
            </div>
          ) : playlists.length === 0 ? (
            <p className="text-xs text-center text-gray-500 py-6">Bạn chưa có playlist nào. Hãy tạo playlist mới bên dưới!</p>
          ) : (
            playlists.map((pl) => {
              const isAdded = isTrackInPlaylist(pl.id);
              const isPending = pendingPlaylistId === pl.id;
              return (
                <div
                  key={pl.id}
                  onClick={() => handleToggle(pl)}
                  className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all duration-200
                    ${isAdded
                      ? 'bg-[#525252] border-[#686868] text-white'
                      : 'bg-[#1b202c] border-[#242a3a] text-gray-300 hover:bg-[#202636]'}
                    ${isPending || isMutating ? 'opacity-60 cursor-wait' : ''}`}
                >
                  <div className="flex items-center gap-3">
                    <PlaylistCover
                      playlist={pl}
                      coverImages={playlistCovers[pl.id] || []}
                      className="w-9 h-9 rounded-lg"
                      iconClassName="w-4 h-4"
                    />
                    <div>
                      <p className="text-xs font-bold text-white">{pl.title}</p>
                      <p className="text-[10px] text-gray-400">{pl.trackCount ?? 0} bài hát</p>
                    </div>
                  </div>

                  <div className={`w-5 h-5 rounded-md flex items-center justify-center border
                    ${isAdded ? 'bg-[#525252] border-[#686868] text-white' : 'border-gray-500'}`}
                  >
                    {isPending
                      ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      : isAdded && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Create new playlist toggle */}
        <div className="pt-3 border-t border-[#212635]">
          {showCreateForm ? (
            <form onSubmit={handleCreate} className="space-y-2">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Tên danh sách phát mới..."
                maxLength={100}
                disabled={isCreating}
                className="w-full bg-[#1a1f2b] border border-[#2b3245] rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#2fd17b] disabled:opacity-60"
                autoFocus
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  disabled={isCreating}
                  className="flex-1 py-1.5 rounded-lg bg-[#202534] text-xs text-gray-300 disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isCreating || !newTitle.trim()}
                  className="flex-1 py-1.5 rounded-lg bg-[#2fd17b] hover:bg-[#28b86c] text-xs font-bold text-black disabled:opacity-50 inline-flex items-center justify-center gap-1"
                >
                  {isCreating && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>Tạo & Thêm</span>
                </button>
              </div>
            </form>
          ) : (
            <button
              onClick={() => setShowCreateForm(true)}
              disabled={isLoadingPlaylists || isLoadingMembership}
              className="w-full py-2.5 rounded-xl border border-dashed border-[#2fd17b]/40 hover:bg-[#152a20] text-[#2fd17b] text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo danh sách phát mới</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
