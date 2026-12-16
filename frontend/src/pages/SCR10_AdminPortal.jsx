import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck, UserCheck, Users, FileX, Check,
  X, Lock, Unlock, AlertTriangle, ShieldAlert,
  RefreshCw, Loader2, ChevronLeft, ChevronRight,
  CheckCircle2, AlertCircle, Calendar,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useMusic } from '../contexts/MusicContext';
import { UserAvatar } from '../components/common/UserAvatar';
import {
  fetchPendingCreatorApplications,
  reviewCreatorApplication,
} from '../api/services/admin';

const PENDING_PAGE_LIMIT = 10;

function formatDateTime(isoString) {
  if (!isoString) return '—';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const SCR10_AdminPortal = () => {
  const { currentUser, users, authorizedFetch, adminToggleUserStatus, showToast } = useAuth();
  const { tracks, adminToggleTrackViolation } = useMusic();

  const [activeTab, setActiveTab] = useState('tab1'); // 'tab1' | 'tab2' | 'tab3'
  const [userRoleFilter, setUserRoleFilter] = useState('all');

  // Tab 1: Pending creator applications state (API-24 / API-25)
  const [pendingApplications, setPendingApplications] = useState([]);
  const [pendingPagination, setPendingPagination] = useState({
    page: 1,
    limit: PENDING_PAGE_LIMIT,
    total: 0,
  });
  const [pendingPage, setPendingPage] = useState(1);
  const [isLoadingPending, setIsLoadingPending] = useState(true);
  const [isRefreshingPending, setIsRefreshingPending] = useState(false);
  const [pendingError, setPendingError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState('');
  const [reviewingAppId, setReviewingAppId] = useState(null);

  // Reject reason modal state
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectValidationError, setRejectValidationError] = useState('');

  const isAdmin = currentUser?.role === 'admin';

  const loadPendingApplications = useCallback(async (pageToLoad, { isRefresh = false } = {}) => {
    if (!isAdmin) return;

    if (isRefresh) {
      setIsRefreshingPending(true);
    } else {
      setIsLoadingPending(true);
    }
    setPendingError('');

    try {
      const result = await fetchPendingCreatorApplications(authorizedFetch, {
        page: pageToLoad,
        limit: PENDING_PAGE_LIMIT,
      });

      if (result.ok) {
        const items = Array.isArray(result.data) ? result.data : [];
        const paginationData = result.pagination || {
          page: pageToLoad,
          limit: PENDING_PAGE_LIMIT,
          total: items.length,
        };
        setPendingApplications(items);
        setPendingPagination(paginationData);
        return;
      }

      if (result.status !== 401) {
        const message =
          result.status === 0
            ? 'Không thể kết nối máy chủ. Vui lòng thử lại.'
            : result.status === 403
              ? 'Bạn không có quyền truy cập danh sách hồ sơ chờ duyệt.'
              : result.error?.message || 'Không tải được danh sách hồ sơ chờ duyệt.';
        setPendingError(message);
      }
    } finally {
      setIsLoadingPending(false);
      setIsRefreshingPending(false);
    }
  }, [authorizedFetch, isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    loadPendingApplications(pendingPage);
  }, [isAdmin, pendingPage, loadPendingApplications]);

  const reloadAfterReview = useCallback(async () => {
    const nextPage = pendingApplications.length <= 1 && pendingPage > 1
      ? pendingPage - 1
      : pendingPage;

    if (nextPage !== pendingPage) {
      setPendingPage(nextPage);
    } else {
      await loadPendingApplications(nextPage, { isRefresh: true });
    }
  }, [loadPendingApplications, pendingApplications.length, pendingPage]);

  const handleApproveApplication = async (application) => {
    if (reviewingAppId !== null) return;

    setReviewingAppId(application.applicationId);
    setPendingError('');
    setReviewSuccess('');

    try {
      const result = await reviewCreatorApplication(
        authorizedFetch,
        application.applicationId,
        { decision: 'approve' },
      );

      if (result.ok) {
        const msg = `Đã phê duyệt hồ sơ #${application.applicationId} (${application.submittedChannelName}).`;
        setReviewSuccess(msg);
        showToast(msg, 'success');
        await reloadAfterReview();
        return;
      }

      if (result.status !== 401) {
        const errMsg =
          result.status === 404
            ? 'Hồ sơ không tồn tại hoặc đã bị xóa.'
            : result.status === 409
              ? result.error?.message || 'Hồ sơ đã được xử lý trước đó hoặc người nộp không hợp lệ.'
              : result.status === 0
                ? 'Không thể kết nối máy chủ. Vui lòng thử lại.'
                : result.error?.message || 'Không thể phê duyệt hồ sơ lúc này.';
        setPendingError(errMsg);
        showToast(errMsg, 'error');

        if (result.status === 404 || result.status === 409) {
          await reloadAfterReview();
        }
      }
    } finally {
      setReviewingAppId(null);
    }
  };

  const openRejectModal = (application) => {
    if (reviewingAppId !== null) return;
    setRejectTarget(application);
    setRejectionReason('');
    setRejectValidationError('');
  };

  const closeRejectModal = () => {
    if (reviewingAppId !== null) return;
    setRejectTarget(null);
    setRejectionReason('');
    setRejectValidationError('');
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget || reviewingAppId !== null) return;

    const trimmed = rejectionReason.trim();
    const codePointCount = Array.from(trimmed).length;
    if (codePointCount < 1 || codePointCount > 500) {
      setRejectValidationError('Lý do từ chối bắt buộc nhập từ 1 đến 500 ký tự.');
      return;
    }
    if (trimmed.includes('\0')) {
      setRejectValidationError('Lý do từ chối chứa ký tự không được hỗ trợ.');
      return;
    }

    setReviewingAppId(rejectTarget.applicationId);
    setRejectValidationError('');
    setPendingError('');
    setReviewSuccess('');

    try {
      const result = await reviewCreatorApplication(
        authorizedFetch,
        rejectTarget.applicationId,
        { decision: 'reject', rejectionReason: trimmed },
      );

      if (result.ok) {
        const msg = `Đã từ chối hồ sơ #${rejectTarget.applicationId} (${rejectTarget.submittedChannelName}).`;
        setReviewSuccess(msg);
        showToast(msg, 'info');
        setRejectTarget(null);
        setRejectionReason('');
        await reloadAfterReview();
        return;
      }

      if (result.status === 400) {
        const fieldError = result.error?.details?.fields?.find(
          (f) => f.field === 'body.rejectionReason' || f.field === 'rejectionReason',
        );
        setRejectValidationError(
          fieldError?.reason || result.error?.message || 'Lý do từ chối không hợp lệ.',
        );
        return;
      }

      if (result.status === 404 || result.status === 409) {
        const errMsg =
          result.status === 404
            ? 'Hồ sơ không tồn tại hoặc đã bị xóa.'
            : result.error?.message || 'Hồ sơ đã được xử lý trước đó hoặc người nộp không hợp lệ.';
        setPendingError(errMsg);
        showToast(errMsg, 'error');
        setRejectTarget(null);
        setRejectionReason('');
        await reloadAfterReview();
        return;
      }

      if (result.status !== 401) {
        setRejectValidationError(
          result.status === 0
            ? 'Không thể kết nối máy chủ. Vui lòng thử lại.'
            : result.error?.message || 'Không thể từ chối hồ sơ lúc này.',
        );
      }
    } finally {
      setReviewingAppId(null);
    }
  };

  // Guard: Only admin
  if (!isAdmin) {
    return (
      <div className="py-20 text-center space-y-4 max-w-md mx-auto">
        <ShieldAlert className="w-16 h-16 text-rose-500 mx-auto" />
        <h2 className="text-xl font-bold text-white">Yêu Cầu Quyền Quản Trị Tối Cao</h2>
        <p className="text-xs text-gray-400">
          Chỉ có tài khoản có vai trò Quản trị viên (Admin) mới có quyền truy cập bảng điều khiển này.
        </p>
      </div>
    );
  }

  const totalPending = pendingPagination.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalPending / (pendingPagination.limit || PENDING_PAGE_LIMIT)));
  const trimmedReasonCount = Array.from(rejectionReason.trim()).length;

  // Tab 2: Filtered users list
  const filteredUsers = users.filter(u => {
    if (userRoleFilter === 'all') return true;
    return u.role === userRoleFilter;
  });

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#212635]">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 bg-amber-950/60 border border-amber-500/30 px-2.5 py-0.5 rounded-full">
              HỆ THỐNG QUẢN TRỊ TỐI CAO
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5 mt-1.5">
            <ShieldCheck className="w-6 h-6 text-amber-400" />
            <span>Bảng Điều Khiển Quản Trị Hệ Thống</span>
          </h1>
          <p className="text-xs text-gray-400 mt-0.5">
            Quản trị viên: <strong className="text-white">{currentUser.username}</strong> ({currentUser.email})
          </p>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-3 border-b border-[#212635] pb-3 text-xs">
        <button
          onClick={() => setActiveTab('tab1')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all
            ${activeTab === 'tab1' 
              ? 'bg-[#525252] text-white shadow-md border border-[#686868]' 
              : 'bg-[#181c26] text-gray-400 hover:text-white border border-[#262c3b]'}`}
        >
          <UserCheck className="w-4 h-4" />
          <span>Tab 1: Phê Duyệt Creator</span>
          {totalPending > 0 && (
            <span className="min-w-5 h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] flex items-center justify-center font-bold">
              {totalPending}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('tab2')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all
            ${activeTab === 'tab2' 
              ? 'bg-[#525252] text-white shadow-md border border-[#686868]' 
              : 'bg-[#181c26] text-gray-400 hover:text-white border border-[#262c3b]'}`}
        >
          <Users className="w-4 h-4" />
          <span>Tab 2: Quản Lý Người Dùng</span>
        </button>

        <button
          onClick={() => setActiveTab('tab3')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all
            ${activeTab === 'tab3' 
              ? 'bg-[#525252] text-white shadow-md border border-[#686868]' 
              : 'bg-[#181c26] text-gray-400 hover:text-white border border-[#262c3b]'}`}
        >
          <FileX className="w-4 h-4" />
          <span>Tab 3: Kiểm Duyệt Nội Dung</span>
        </button>
      </div>

      {/* TAB 1: PHÊ DUYỆT CREATOR [UC12] */}
      {activeTab === 'tab1' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Danh sách hồ sơ chờ phê duyệt ({totalPending})
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Thứ tự: Cũ nhất trước • Xét duyệt theo ID hồ sơ (SCR10 / UC12)
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadPendingApplications(pendingPage, { isRefresh: true })}
              disabled={isLoadingPending || isRefreshingPending || reviewingAppId !== null}
              className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-[#181c26] hover:bg-[#222838] border border-[#2a3142] text-xs font-semibold text-gray-200 flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingPending ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>

          {reviewSuccess && (
            <div className="flex items-center gap-2 rounded-xl border border-[#2fd17b]/40 bg-[#142e22] px-4 py-3 text-xs text-[#2fd17b]">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{reviewSuccess}</span>
            </div>
          )}

          {pendingError && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-xs text-rose-300">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{pendingError}</span>
              </div>
              <button
                type="button"
                onClick={() => loadPendingApplications(pendingPage, { isRefresh: true })}
                className="px-2.5 py-1 rounded-lg bg-rose-900/60 hover:bg-rose-900 text-rose-200 font-semibold flex-shrink-0"
              >
                Thử lại
              </button>
            </div>
          )}

          <div className="bg-[#141720] border border-[#212634] rounded-2xl overflow-hidden shadow-md">
            <div className="grid grid-cols-12 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-gray-500 border-b border-[#1f2433]">
              <span className="col-span-3">Hồ sơ & Người nộp</span>
              <span className="col-span-3">Nghệ danh / Kênh</span>
              <span className="col-span-2">Ngày nộp</span>
              <span className="col-span-2">Mô tả / Lĩnh vực</span>
              <span className="col-span-2 text-right">Phê duyệt</span>
            </div>

            {isLoadingPending ? (
              <div className="py-16 flex items-center justify-center gap-2 text-xs text-gray-400">
                <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
                <span>Đang tải danh sách hồ sơ chờ duyệt...</span>
              </div>
            ) : pendingApplications.length === 0 ? (
              <div className="py-16 text-center text-gray-500 text-xs">
                Không có hồ sơ đăng ký Creator nào đang chờ duyệt.
              </div>
            ) : (
              <div className="divide-y divide-[#1b202c]">
                {pendingApplications.map((item) => {
                  const isItemReviewing = reviewingAppId === item.applicationId;
                  const isAnyReviewing = reviewingAppId !== null;

                  return (
                    <div key={item.applicationId} className="grid grid-cols-12 items-center px-5 py-4 hover:bg-[#181c26] transition-colors gap-2">
                      <div className="col-span-3 flex items-center gap-3 overflow-hidden">
                        <UserAvatar alt={item.username} className="w-9 h-9 rounded-full" />
                        <div className="overflow-hidden">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-mono font-bold text-amber-300 bg-amber-950/60 border border-amber-500/30 px-1.5 py-0.5 rounded">
                              #{item.applicationId}
                            </span>
                            <p className="text-xs font-bold text-white truncate">{item.username}</p>
                          </div>
                          <p className="text-[11px] text-gray-400 truncate mt-0.5">{item.email}</p>
                        </div>
                      </div>

                      <div className="col-span-3 overflow-hidden pr-2">
                        <p className="text-xs font-semibold text-[#2fd17b] truncate">
                          {item.submittedChannelName}
                        </p>
                        <p className="text-[11px] text-gray-400 truncate mt-0.5">
                          {item.activityField}
                        </p>
                      </div>

                      <div className="col-span-2 text-[11px] text-gray-300 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-gray-500 flex-shrink-0" />
                        <span>{formatDateTime(item.submittedAt)}</span>
                      </div>

                      <div className="col-span-2 text-xs text-gray-400 truncate pr-2" title={item.submittedBio || ''}>
                        {item.submittedBio || 'Không có mô tả'}
                      </div>

                      <div className="col-span-2 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleApproveApplication(item)}
                          disabled={isAnyReviewing}
                          className="px-2.5 py-1.5 rounded-lg bg-[#142e22] hover:bg-[#1e4734] border border-[#2fd17b]/40 text-[#2fd17b] text-xs font-bold flex items-center gap-1 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          title={`Duyệt hồ sơ #${item.applicationId}`}
                        >
                          {isItemReviewing ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>Duyệt</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openRejectModal(item)}
                          disabled={isAnyReviewing}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-1 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          title={`Từ chối hồ sơ #${item.applicationId}`}
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Từ chối</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination Footer */}
            {!isLoadingPending && totalPending > 0 && (
              <div className="flex items-center justify-between px-5 py-3 border-t border-[#1f2433] bg-[#12151d] text-xs text-gray-400">
                <span>
                  Trang <strong className="text-white">{pendingPagination.page}</strong> / {totalPages} • Tổng {totalPending} hồ sơ
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingPage((p) => Math.max(1, p - 1))}
                    disabled={pendingPage <= 1 || isRefreshingPending || reviewingAppId !== null}
                    className="px-2.5 py-1 rounded-lg bg-[#181c26] hover:bg-[#222838] border border-[#2a3142] text-gray-200 flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Trước</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingPage((p) => Math.min(totalPages, p + 1))}
                    disabled={pendingPage >= totalPages || isRefreshingPending || reviewingAppId !== null}
                    className="px-2.5 py-1 rounded-lg bg-[#181c26] hover:bg-[#222838] border border-[#2a3142] text-gray-200 flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <span>Sau</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#262c3b] bg-[#141720] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 id="reject-modal-title" className="text-base font-bold text-white">
                  Từ chối hồ sơ #{rejectTarget.applicationId}
                </h4>
                <p className="text-xs text-gray-400 mt-1">
                  Người nộp: <strong className="text-gray-200">{rejectTarget.username}</strong> • Kênh:{' '}
                  <strong className="text-[#2fd17b]">{rejectTarget.submittedChannelName}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={closeRejectModal}
                disabled={reviewingAppId !== null}
                className="text-gray-400 hover:text-white disabled:opacity-50"
                aria-label="Đóng hộp thoại từ chối"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReject} className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="rejection-reason-input" className="font-semibold text-gray-200">
                    Lý do từ chối <span className="text-rose-400">*</span>
                  </label>
                  <span className={`${trimmedReasonCount > 500 ? 'text-rose-400' : 'text-gray-400'}`}>
                    {trimmedReasonCount}/500 ký tự
                  </span>
                </div>
                <textarea
                  id="rejection-reason-input"
                  rows={4}
                  value={rejectionReason}
                  onChange={(e) => {
                    setRejectionReason(e.target.value);
                    if (rejectValidationError) setRejectValidationError('');
                  }}
                  placeholder="Nhập lý do từ chối rõ ràng để người dùng chỉnh sửa và nộp lại..."
                  disabled={reviewingAppId !== null}
                  className="w-full rounded-xl border border-[#2a3142] bg-[#0f1219] px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:border-rose-500/60 focus:outline-none disabled:opacity-60"
                />
                {rejectValidationError && (
                  <p className="text-xs text-rose-400 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>{rejectValidationError}</span>
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeRejectModal}
                  disabled={reviewingAppId !== null}
                  className="px-4 py-2 rounded-xl border border-[#2a3142] bg-[#181c26] hover:bg-[#222838] text-xs font-semibold text-gray-300 disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={reviewingAppId !== null}
                  className="px-4 py-2 rounded-xl border border-rose-500/40 bg-rose-950/70 hover:bg-rose-900 text-xs font-bold text-rose-200 flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {reviewingAppId === rejectTarget.applicationId ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang xử lý...</span>
                    </>
                  ) : (
                    <>
                      <X className="w-3.5 h-3.5" />
                      <span>Xác nhận từ chối</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: QUẢN LÝ NGƯỜI DÙNG [UC10] */}
      {activeTab === 'tab2' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-400">Lọc theo vai trò:</span>
              <div className="flex gap-1 bg-[#161922] p-1 rounded-xl border border-[#242938]">
                {['all', 'listener', 'creator', 'admin'].map((role) => (
                  <button
                    key={role}
                    onClick={() => setUserRoleFilter(role)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-colors
                      ${userRoleFilter === role ? 'bg-[#242b3b] text-white' : 'text-gray-400 hover:text-white'}`}
                  >
                    {role === 'all' ? 'Tất cả' : role}
                  </button>
                ))}
              </div>
            </div>
            <span className="text-xs text-gray-400">Tổng cộng {filteredUsers.length} tài khoản</span>
          </div>

          <div className="bg-[#141720] border border-[#212634] rounded-2xl overflow-hidden shadow-md">
            <div className="grid grid-cols-12 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-gray-500 border-b border-[#1f2433]">
              <span className="col-span-4">Tài khoản</span>
              <span className="col-span-3">Vai trò & Quyền</span>
              <span className="col-span-3">Trạng thái</span>
              <span className="col-span-2 text-right">Khóa / Mở</span>
            </div>

            <div className="divide-y divide-[#1b202c]">
              {filteredUsers.map((u) => {
                const isLocked = !!u.deleted_at;
                const isSelf = u.id === currentUser.id;

                return (
                  <div key={u.id} className="grid grid-cols-12 items-center px-5 py-3.5 hover:bg-[#181c26] transition-colors">
                    <div className="col-span-4 flex items-center gap-3 overflow-hidden">
                      <img src={u.avatar_url} alt={u.username} className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
                      <div className="overflow-hidden">
                        <p className="text-xs font-bold text-white truncate">{u.username}</p>
                        <p className="text-[11px] text-gray-400 truncate">{u.email}</p>
                      </div>
                    </div>

                    <div className="col-span-3">
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border
                        ${u.role === 'admin' ? 'bg-amber-950/60 text-amber-300 border-amber-500/30' : ''}
                        ${u.role === 'creator' ? 'bg-[#142e22] text-[#2fd17b] border-[#2fd17b]/30' : ''}
                        ${u.role === 'listener' ? 'bg-[#1f2433] text-gray-300 border-gray-700' : ''}
                      `}>
                        {u.role}
                      </span>
                    </div>

                    <div className="col-span-3 text-xs">
                      {isLocked ? (
                        <span className="text-[10px] font-bold text-rose-400 bg-rose-950/60 border border-rose-500/30 px-2 py-0.5 rounded">
                          Đã bị khóa
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 rounded">
                          Bình thường
                        </span>
                      )}
                    </div>

                    <div className="col-span-2 flex items-center justify-end">
                      {!isSelf ? (
                        <button
                          onClick={() => adminToggleUserStatus(u.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors
                            ${isLocked 
                              ? 'bg-emerald-950/60 text-emerald-400 hover:bg-emerald-900 border border-emerald-500/30' 
                              : 'bg-rose-950/60 text-rose-300 hover:bg-rose-900 border border-rose-500/30'}`}
                        >
                          {isLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          <span>{isLocked ? 'Mở khóa' : 'Khóa'}</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-gray-500 italic">Hiện tại</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: KIỂM DUYỆT NỘI DUNG [UC11] */}
      {activeTab === 'tab3' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">
              Kho tác phẩm toàn hệ thống ({tracks.length})
            </h3>
            <span className="text-xs text-gray-400">Kiểm tra và xử lý vi phạm bản quyền / nội dung xấu</span>
          </div>

          <div className="bg-[#141720] border border-[#212634] rounded-2xl overflow-hidden shadow-md">
            <div className="grid grid-cols-12 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-gray-500 border-b border-[#1f2433]">
              <span className="col-span-5">Tác phẩm & Nghệ sĩ</span>
              <span className="col-span-3">Thể loại & Loại</span>
              <span className="col-span-2">Trạng thái</span>
              <span className="col-span-2 text-right">Kiểm duyệt</span>
            </div>

            <div className="divide-y divide-[#1b202c]">
              {tracks.map((t) => {
                const isViolation = !!t.deleted_at;

                return (
                  <div key={t.id} className="grid grid-cols-12 items-center px-5 py-3.5 hover:bg-[#181c26] transition-colors">
                    <div className="col-span-5 flex items-center gap-3 overflow-hidden">
                      <img src={t.cover_image_path} alt={t.title} className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />
                      <div className="overflow-hidden">
                        <p className="text-xs font-bold text-white truncate">{t.title}</p>
                        <p className="text-[11px] text-gray-400 truncate">{t.artist_name}</p>
                      </div>
                    </div>

                    <div className="col-span-3 text-xs text-gray-300">
                      {t.genre_name} <span className="text-[10px] text-gray-500">({t.track_type})</span>
                    </div>

                    <div className="col-span-2 text-xs">
                      {isViolation ? (
                        <span className="text-[10px] font-bold text-rose-400 bg-rose-950/60 border border-rose-500/30 px-2 py-0.5 rounded">
                          Đã ẩn / Vi phạm
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 rounded">
                          Hợp lệ
                        </span>
                      )}
                    </div>

                    <div className="col-span-2 flex items-center justify-end">
                      <button
                        onClick={() => {
                          adminToggleTrackViolation(t.id);
                          showToast(isViolation ? `Đã khôi phục "${t.title}"` : `Đã gỡ bỏ "${t.title}" do vi phạm`, 'info');
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors
                          ${isViolation 
                            ? 'bg-emerald-950/60 text-emerald-400 hover:bg-emerald-900 border border-emerald-500/30' 
                            : 'bg-rose-950/60 text-rose-300 hover:bg-rose-900 border border-rose-500/30'}`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>{isViolation ? 'Khôi phục' : 'Gỡ vi phạm'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
