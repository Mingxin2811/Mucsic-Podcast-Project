import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, Plus, Edit3, Trash2, Play, 
  BarChart3, Music2, Mic, AlertTriangle, X, Check, Eye, Loader2, RefreshCw 
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useAudioPlayer } from '../contexts/AudioPlayerContext';
import { ROUTES } from '../router/routes';
import {
  deleteTrack,
  fetchGenres,
  fetchMyUploads,
  fetchTrackDetail,
  normalizeApiTrack,
  updateTrack,
} from '../api/services/tracks';

export const SCR09_CreatorStudio = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, authorizedFetch, showToast } = useAuth();
  const { playTrack } = useAudioPlayer();

  const [myTracks, setMyTracks] = useState(() => {
    const uploaded = location.state?.uploadedTrack;
    return uploaded ? [normalizeApiTrack(uploaded)] : [];
  });
  const [genres, setGenres] = useState([]);
  const [isLoadingTracks, setIsLoadingTracks] = useState(true);
  const [tracksError, setTracksError] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'active' | 'deleted'
  const [editingTrack, setEditingTrack] = useState(null);
  const [editError, setEditError] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [openingEditId, setOpeningEditId] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const isAuthorizedCreator =
    Boolean(currentUser) && (currentUser.role === 'creator' || currentUser.role === 'admin');

  const loadStudioData = useCallback(async () => {
    if (!isAuthorizedCreator) return;
    setIsLoadingTracks(true);
    setTracksError('');

    const [uploadsRes, genresRes] = await Promise.all([
      fetchMyUploads(authorizedFetch, { page: 1, limit: 50 }),
      fetchGenres(),
    ]);

    if (genresRes.ok && Array.isArray(genresRes.data)) {
      setGenres(genresRes.data);
    }

    if (uploadsRes.ok && Array.isArray(uploadsRes.data)) {
      const normalized = uploadsRes.data.map(normalizeApiTrack);
      const uploaded = location.state?.uploadedTrack
        ? normalizeApiTrack(location.state.uploadedTrack)
        : null;
      if (uploaded && !normalized.some((t) => t.id === uploaded.id)) {
        setMyTracks([uploaded, ...normalized]);
      } else {
        setMyTracks(normalized);
      }
    } else if (uploadsRes.status !== 401) {
      setTracksError(
        uploadsRes.error?.message || 'Không thể tải danh sách tác phẩm từ máy chủ.',
      );
    }

    setIsLoadingTracks(false);
  }, [authorizedFetch, isAuthorizedCreator, location.state]);

  useEffect(() => {
    loadStudioData();
  }, [loadStudioData]);

  // Guard: Only approved creator or admin
  if (!isAuthorizedCreator) {
    return (
      <div className="py-20 text-center space-y-4 max-w-md mx-auto">
        <LayoutDashboard className="w-16 h-16 text-gray-600 mx-auto" />
        <h2 className="text-xl font-bold text-white">Yêu Cầu Quyền Creator Studio</h2>
        <p className="text-xs text-gray-400">
          Bạn cần nộp hồ sơ và được Ban Quản Trị phê duyệt tài khoản Creator tại trang cá nhân để mở không gian này.
        </p>
        <button
          onClick={() => navigate(ROUTES.PROFILE)}
          className="px-6 py-2.5 rounded-xl bg-[#2fd17b] text-black font-extrabold text-xs shadow-brand-glow"
        >
          Nộp hồ sơ Creator tại Hồ sơ
        </button>
      </div>
    );
  }

  const filteredTracks = myTracks.filter(t => {
    if (filterStatus === 'active') return !t.deleted_at;
    if (filterStatus === 'deleted') return !!t.deleted_at;
    return true;
  });

  const totalPlays = myTracks.reduce((acc, t) => acc + t.play_count, 0);
  const totalActive = myTracks.filter(t => !t.deleted_at).length;

  const handleOpenEdit = async (track) => {
    if (openingEditId !== null || isSavingEdit) return;
    setOpeningEditId(track.id);
    setEditError('');
    const result = await fetchTrackDetail(track.id);
    setOpeningEditId(null);

    if (!result.ok || !result.data) {
      showToast(
        result.status === 404
          ? 'Tác phẩm không còn tồn tại hoặc đã bị gỡ.'
          : result.status === 0
            ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
            : result.error?.message || 'Không thể tải thông tin chi tiết tác phẩm.',
        'error',
      );
      return;
    }

    const detail = normalizeApiTrack(result.data);
    setEditingTrack({
      ...track,
      ...detail,
      genre_id: detail.genre_id ?? '',
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingTrack || isSavingEdit) return;

    const title = editingTrack.title.trim();
    if (!title) {
      setEditError('Tiêu đề tác phẩm là bắt buộc.');
      return;
    }
    const genreId = Number(editingTrack.genre_id);
    if (!Number.isInteger(genreId) || genreId <= 0) {
      setEditError('Vui lòng chọn thể loại hợp lệ.');
      return;
    }

    const payload = { title, genreId };
    if (editingTrack.track_type === 'music') {
      const lyrics = (editingTrack.lyrics || '').trim();
      payload.lyrics = lyrics || null;
    } else {
      const description = (editingTrack.description || '').trim();
      payload.description = description || null;
    }

    setIsSavingEdit(true);
    setEditError('');
    const result = await updateTrack(authorizedFetch, editingTrack.id, payload);
    setIsSavingEdit(false);

    if (!result.ok || !result.data) {
      if (result.status !== 401) {
        const fieldError = result.error?.details?.fields?.[0]?.reason;
        setEditError(
          result.status === 404
            ? result.error?.message || 'Tác phẩm không tồn tại hoặc không thuộc quyền sửa của bạn.'
            : result.status === 0
              ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
              : fieldError || result.error?.message || 'Không thể cập nhật thông tin tác phẩm.',
        );
      }
      return;
    }

    const updated = normalizeApiTrack(result.data);
    setMyTracks((prev) => prev.map((item) => (
      item.id === updated.id
        ? { ...item, ...updated, deleted_at: item.deleted_at ?? updated.deleted_at ?? null }
        : item
    )));
    showToast(result.message || `Đã cập nhật thông tin "${updated.title}"`, 'success');
    setEditingTrack(null);
  };

  const handleSoftDelete = async (id) => {
    if (isDeleting) return;
    setIsDeleting(true);
    setDeleteError('');
    const result = await deleteTrack(authorizedFetch, id);
    setIsDeleting(false);

    if (result.ok) {
      const deletedAt = new Date().toISOString();
      setMyTracks((prev) => prev.map((item) => (
        item.id === id ? { ...item, deleted_at: deletedAt } : item
      )));
      showToast('Tác phẩm đã được chuyển sang trạng thái xóa mềm (ẩn khỏi người dùng)', 'info');
      setDeleteConfirmId(null);
      return;
    }

    if (result.status !== 401) {
      const message =
        result.status === 404
          ? result.error?.message || 'Tác phẩm không tồn tại hoặc không thuộc quyền của bạn.'
          : result.status === 0
            ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
            : result.error?.message || 'Không thể gỡ tác phẩm lúc này.';
      setDeleteError(message);
      showToast(message, 'error');
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <LayoutDashboard className="w-6 h-6 text-[#2fd17b]" />
            <span>Quản Lý Tác Phẩm Của Tôi (SCR09 - Creator Studio)</span>
          </h1>
          <p className="text-xs text-gray-400 mt-0.5">
            Kênh: <strong className="text-white">{currentUser.channelName || currentUser.channel_name || currentUser.username}</strong> • Thống kê và chỉnh sửa kho nội dung
          </p>
        </div>

        <button
          onClick={() => navigate(ROUTES.CREATOR_UPLOAD)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2fd17b] hover:bg-[#28b86c] text-black font-extrabold text-xs shadow-brand-glow transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>+ Tải Lên Tác Phẩm Mới</span>
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-[#141720] border border-[#212634] shadow-md">
          <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold">Tổng lượt nghe</p>
          <h3 className="text-2xl font-extrabold text-white mt-1 font-mono">
            {totalPlays.toLocaleString('vi-VN')}
          </h3>
          <span className="text-[10px] text-[#2fd17b] mt-1 block">Tăng trưởng ổn định</span>
        </div>

        <div className="p-5 rounded-2xl bg-[#141720] border border-[#212634] shadow-md">
          <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold">Tác phẩm đang hiển thị</p>
          <h3 className="text-2xl font-extrabold text-white mt-1 font-mono">
            {totalActive} / {myTracks.length}
          </h3>
          <span className="text-[10px] text-gray-400 mt-1 block">Hoạt động công khai</span>
        </div>

        <div className="p-5 rounded-2xl bg-[#141720] border border-[#212634] shadow-md">
          <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold">Trạng thái Kênh</p>
          <div className="flex items-center gap-2 mt-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#2fd17b]" />
            <span className="text-sm font-bold text-white capitalize">{currentUser.creatorStatus || currentUser.creator_status} (Đã xác minh)</span>
          </div>
          <span className="text-[10px] text-gray-400 mt-1 block">Sẵn sàng phân phối toàn cầu</span>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between border-b border-[#212635] pb-3">
        <div className="flex items-center gap-2 text-xs">
          <button
            onClick={() => setFilterStatus('all')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors
              ${filterStatus === 'all' ? 'bg-[#525252] text-white' : 'text-gray-400 hover:text-white'}`}
          >
            Tất cả ({myTracks.length})
          </button>
          <button
            onClick={() => setFilterStatus('active')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors
              ${filterStatus === 'active' ? 'bg-[#525252] text-white' : 'text-gray-400 hover:text-white'}`}
          >
            Đang hiển thị ({totalActive})
          </button>
          <button
            onClick={() => setFilterStatus('deleted')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors
              ${filterStatus === 'deleted' ? 'bg-[#525252] text-white' : 'text-gray-400 hover:text-white'}`}
          >
            Đã bị gỡ ({myTracks.length - totalActive})
          </button>
        </div>
      </div>

      {/* Tracks Management Table */}
      <div className="bg-[#141720] border border-[#212634] rounded-2xl overflow-hidden shadow-md">
        <div className="grid grid-cols-12 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-gray-500 border-b border-[#1f2433]">
          <span className="col-span-5 sm:col-span-5">Tác phẩm</span>
          <span className="hidden sm:block sm:col-span-2">Thể loại & Loại</span>
          <span className="hidden sm:block sm:col-span-2">Lượt nghe</span>
          <span className="col-span-3 sm:col-span-1">Trạng thái</span>
          <span className="col-span-4 sm:col-span-2 text-right">Thao tác</span>
        </div>

        {tracksError && (
          <div className="px-5 py-3 bg-rose-950/50 border-b border-rose-500/30 flex items-center justify-between text-xs text-rose-200">
            <span>{tracksError}</span>
            <button
              type="button"
              onClick={loadStudioData}
              className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-bold flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Thử lại</span>
            </button>
          </div>
        )}

        {isLoadingTracks && myTracks.length === 0 ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs text-gray-400">
            <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
            <span>Đang tải danh sách tác phẩm của bạn...</span>
          </div>
        ) : filteredTracks.length === 0 ? (
          <div className="py-16 text-center text-gray-500 text-xs space-y-2">
            <p>Không có tác phẩm nào theo bộ lọc này.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#1b202c]">
            {filteredTracks.map((track) => {
              const isDeleted = !!track.deleted_at;

              return (
                <div
                  key={track.id}
                  className={`grid grid-cols-12 items-center px-5 py-3.5 hover:bg-[#181c26] transition-colors
                    ${isDeleted ? 'opacity-50 bg-[#161317]' : ''}`}
                >
                  {/* Title & Cover */}
                  <div className="col-span-5 sm:col-span-5 flex items-center gap-3 overflow-hidden pr-2">
                    <img 
                      src={track.cover_image_path} 
                      alt={track.title} 
                      className="w-10 h-10 rounded-lg object-cover flex-shrink-0"
                    />
                    <div className="overflow-hidden">
                      <p className="text-xs font-bold text-white truncate">{track.title}</p>
                      <p className="text-[11px] text-gray-400 truncate">{track.artist_name}</p>
                    </div>
                  </div>

                  {/* Genre & Type */}
                  <div className="hidden sm:flex sm:col-span-2 items-center gap-1.5 text-xs text-gray-300">
                    <span>{track.genre_name}</span>
                    <span className="text-[10px] text-gray-500 capitalize">({track.track_type})</span>
                  </div>

                  {/* Play count */}
                  <div className="hidden sm:block sm:col-span-2 text-xs font-mono text-gray-300">
                    {track.play_count.toLocaleString('vi-VN')}
                  </div>

                  {/* Status Badge */}
                  <div className="col-span-3 sm:col-span-1">
                    {isDeleted ? (
                      <span className="text-[10px] font-bold text-rose-400 bg-rose-950/60 border border-rose-500/30 px-2 py-0.5 rounded">
                        Đã bị gỡ
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-[#2fd17b] bg-[#142e22] border border-[#2fd17b]/30 px-2 py-0.5 rounded">
                        Hiển thị
                      </span>
                    )}
                  </div>

                  {/* Actions: Listen, Edit, Soft Delete */}
                  <div className="col-span-4 sm:col-span-2 flex items-center justify-end gap-2 text-xs">
                    {!isDeleted && (
                      <>
                        <button
                          onClick={() => playTrack(track, filteredTracks)}
                          className="p-1.5 text-gray-400 hover:text-[#2fd17b] transition-colors"
                          title="Nghe thử"
                        >
                          <Play className="w-4 h-4 fill-current" />
                        </button>

                        <button
                          onClick={() => handleOpenEdit(track)}
                          disabled={openingEditId !== null || isSavingEdit}
                          className="p-1.5 text-gray-400 hover:text-sky-400 transition-colors disabled:opacity-50"
                          title="Chỉnh sửa thông tin"
                        >
                          {openingEditId === track.id
                            ? <Loader2 className="w-4 h-4 animate-spin" />
                            : <Edit3 className="w-4 h-4" />}
                        </button>

                        <button
                          onClick={() => {
                            setDeleteError('');
                            setDeleteConfirmId(track.id);
                          }}
                          className="p-1.5 text-gray-400 hover:text-rose-400 transition-colors"
                          title="Xóa mềm tác phẩm"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Track Modal */}
      {editingTrack && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#161922] border border-[#272d3e] rounded-3xl p-6 max-w-lg w-full shadow-2xl relative">
            <div className="flex items-center justify-between pb-3 border-b border-[#212635]">
              <h3 className="text-base font-bold text-white">Chỉnh Sửa Thông Tin Tác Phẩm</h3>
              <button 
                onClick={() => !isSavingEdit && setEditingTrack(null)}
                disabled={isSavingEdit}
                className="p-1.5 rounded-full hover:bg-[#222736] text-gray-400 hover:text-white disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4 pt-4">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">Tiêu đề *</label>
                <input
                  type="text"
                  value={editingTrack.title}
                  onChange={(e) => setEditingTrack({ ...editingTrack, title: e.target.value })}
                  maxLength={150}
                  required
                  disabled={isSavingEdit}
                  className="w-full bg-[#1b1f2b] border border-[#272d3e] rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#2fd17b] disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">Thể loại</label>
                <select
                  value={editingTrack.genre_id}
                  onChange={(e) => setEditingTrack({ ...editingTrack, genre_id: e.target.value })}
                  disabled={isSavingEdit || genres.length === 0}
                  className="w-full bg-[#1b1f2b] border border-[#272d3e] rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#2fd17b] disabled:opacity-60"
                >
                  {genres.map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
              </div>

              {editingTrack.track_type === 'music' ? (
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">Lời bài hát (Lyrics)</label>
                  <textarea
                    value={editingTrack.lyrics || ''}
                    onChange={(e) => setEditingTrack({ ...editingTrack, lyrics: e.target.value })}
                    rows={4}
                    disabled={isSavingEdit}
                    className="w-full bg-[#1b1f2b] border border-[#272d3e] rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#2fd17b] disabled:opacity-60"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">Show Notes / Timestamps</label>
                  <textarea
                    value={editingTrack.description || ''}
                    onChange={(e) => setEditingTrack({ ...editingTrack, description: e.target.value })}
                    rows={4}
                    disabled={isSavingEdit}
                    className="w-full bg-[#1b1f2b] border border-[#272d3e] rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-purple-400 font-mono disabled:opacity-60"
                  />
                </div>
              )}

              {editError && (
                <p className="text-xs text-rose-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{editError}</span>
                </p>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTrack(null)}
                  disabled={isSavingEdit}
                  className="flex-1 py-2 rounded-xl bg-[#202534] text-xs font-bold text-gray-300 disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="flex-1 py-2 rounded-xl bg-[#2fd17b] hover:bg-[#28b86c] text-xs font-extrabold text-black disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  {isSavingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Lưu Thay Đổi</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div onClick={(event) => event.target === event.currentTarget && setDeleteConfirmId(null)} className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#181418] border border-rose-500/40 rounded-3xl p-6 max-w-sm w-full shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-950/80 flex items-center justify-center mx-auto text-rose-400">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-white">Xác nhận gỡ tác phẩm?</h3>
            <p className="text-xs text-gray-400">
              Tác phẩm sẽ được xóa mềm (soft delete) và ẩn khỏi trang khám phá. Bản ghi vẫn được lưu trữ theo quy định hệ thống.
            </p>
            {deleteError && (
              <p className="text-xs text-rose-400 flex items-center justify-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{deleteError}</span>
              </p>
            )}
            <div className="flex gap-2">
              <button
                onClick={() => setDeleteConfirmId(null)}
                disabled={isDeleting}
                className="flex-1 py-2 rounded-xl bg-[#202534] text-xs font-bold text-gray-300 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                onClick={() => handleSoftDelete(deleteConfirmId)}
                disabled={isDeleting}
                className="flex-1 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-xs font-bold text-white shadow-md disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Xác nhận xóa</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
