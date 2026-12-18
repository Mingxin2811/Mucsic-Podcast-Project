import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck, UserCheck, Users, FileX, Check,
  X, Lock, Unlock, AlertTriangle, ShieldAlert,
  RefreshCw, Loader2, ChevronLeft, ChevronRight,
  CheckCircle2, AlertCircle, Calendar, Search,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { UserAvatar } from '../components/common/UserAvatar';
import {
  deleteAdminTrack,
  fetchAdminTracks,
  fetchAdminUsers,
  fetchPendingCreatorApplications,
  reviewCreatorApplication,
  updateAdminUserStatus,
} from '../api/services/admin';
import { normalizeApiTrack } from '../api/services/tracks';

const PENDING_PAGE_LIMIT = 10;
const USERS_PAGE_LIMIT = 10;
const ADMIN_TRACKS_PAGE_LIMIT = 10;
const SEARCH_KEYWORD_MAX_LENGTH = 100;
const SEARCH_KEYWORD_MAX_TERMS = 10;

function validateSearchKeyword(raw) {
  if (raw.includes('\0')) {
    return 'Từ khóa tìm kiếm chứa ký tự không được hỗ trợ.';
  }
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (Array.from(trimmed.normalize('NFC')).length > SEARCH_KEYWORD_MAX_LENGTH) {
    return `Từ khóa tìm kiếm tối đa ${SEARCH_KEYWORD_MAX_LENGTH} ký tự.`;
  }
  const terms = trimmed.replace(/\s+/g, ' ').split(' ');
  if (terms.length > SEARCH_KEYWORD_MAX_TERMS) {
    return `Từ khóa tìm kiếm tối đa ${SEARCH_KEYWORD_MAX_TERMS} từ.`;
  }
  return '';
}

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
  const { currentUser, authorizedFetch, showToast } = useAuth();

  const [activeTab, setActiveTab] = useState('tab1'); // 'tab1' | 'tab2' | 'tab3'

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

  // Tab 2: Admin users management state (API-22 / API-23)
  const [adminUsers, setAdminUsers] = useState([]);
  const [usersPagination, setUsersPagination] = useState({
    page: 1,
    limit: USERS_PAGE_LIMIT,
    total: 0,
  });
  const [usersPage, setUsersPage] = useState(1);
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [userStatusFilter, setUserStatusFilter] = useState('all');
  const [userSearchInput, setUserSearchInput] = useState('');
  const [userKeyword, setUserKeyword] = useState('');
  const [userSearchValidationError, setUserSearchValidationError] = useState('');
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [isRefreshingUsers, setIsRefreshingUsers] = useState(false);
  const [usersError, setUsersError] = useState('');
  const [usersSuccess, setUsersSuccess] = useState('');
  const [togglingUserId, setTogglingUserId] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusModalError, setStatusModalError] = useState('');

  // Tab 3: Admin tracks moderation state (API-26 / API-27)
  const [adminTracks, setAdminTracks] = useState([]);
  const [adminTracksPagination, setAdminTracksPagination] = useState({
    page: 1,
    limit: ADMIN_TRACKS_PAGE_LIMIT,
    total: 0,
  });
  const [adminTracksPage, setAdminTracksPage] = useState(1);
  const [adminTrackStatusFilter, setAdminTrackStatusFilter] = useState('all');
  const [adminTrackTypeFilter, setAdminTrackTypeFilter] = useState('all');
  const [adminTrackSearchInput, setAdminTrackSearchInput] = useState('');
  const [adminTrackKeyword, setAdminTrackKeyword] = useState('');
  const [adminTrackSearchValidationError, setAdminTrackSearchValidationError] = useState('');
  const [isLoadingAdminTracks, setIsLoadingAdminTracks] = useState(false);
  const [isRefreshingAdminTracks, setIsRefreshingAdminTracks] = useState(false);
  const [adminTracksError, setAdminTracksError] = useState('');
  const [adminTracksSuccess, setAdminTracksSuccess] = useState('');
  const [moderatingTrackId, setModeratingTrackId] = useState(null);
  const [moderationTarget, setModerationTarget] = useState(null);
  const [moderationModalError, setModerationModalError] = useState('');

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

  const loadAdminUsers = useCallback(async ({
    page = usersPage,
    role = userRoleFilter,
    status = userStatusFilter,
    keyword = userKeyword,
  } = {}, { isRefresh = false } = {}) => {
    if (!isAdmin) return;

    if (isRefresh) {
      setIsRefreshingUsers(true);
    } else {
      setIsLoadingUsers(true);
    }
    setUsersError('');

    try {
      const result = await fetchAdminUsers(authorizedFetch, {
        page,
        limit: USERS_PAGE_LIMIT,
        role,
        status,
        keyword,
      });

      if (result.ok) {
        const items = Array.isArray(result.data) ? result.data : [];
        const paginationData = result.pagination || {
          page,
          limit: USERS_PAGE_LIMIT,
          total: items.length,
        };
        setAdminUsers(items);
        setUsersPagination(paginationData);
        return;
      }

      if (result.status !== 401) {
        const message =
          result.status === 0
            ? 'Không thể kết nối máy chủ. Vui lòng thử lại.'
            : result.status === 403
              ? 'Bạn không có quyền truy cập danh sách tài khoản.'
              : result.error?.message || 'Không tải được danh sách tài khoản.';
        setUsersError(message);
      }
    } finally {
      setIsLoadingUsers(false);
      setIsRefreshingUsers(false);
    }
  }, [authorizedFetch, isAdmin, userKeyword, userRoleFilter, userStatusFilter, usersPage]);

  useEffect(() => {
    if (!isAdmin || activeTab !== 'tab2') return;
    loadAdminUsers({
      page: usersPage,
      role: userRoleFilter,
      status: userStatusFilter,
      keyword: userKeyword,
    });
  }, [activeTab, isAdmin, loadAdminUsers, userKeyword, userRoleFilter, userStatusFilter, usersPage]);

  const loadAdminTracks = useCallback(async ({
    page = adminTracksPage,
    status = adminTrackStatusFilter,
    type = adminTrackTypeFilter,
    keyword = adminTrackKeyword,
  } = {}, { isRefresh = false } = {}) => {
    if (!isAdmin) return;

    if (isRefresh) {
      setIsRefreshingAdminTracks(true);
    } else {
      setIsLoadingAdminTracks(true);
    }
    setAdminTracksError('');

    try {
      const result = await fetchAdminTracks(authorizedFetch, {
        page,
        limit: ADMIN_TRACKS_PAGE_LIMIT,
        status,
        type,
        keyword,
      });

      if (result.ok) {
        const items = Array.isArray(result.data) ? result.data : [];
        setAdminTracks(items.map(normalizeApiTrack));
        setAdminTracksPagination(result.pagination || {
          page,
          limit: ADMIN_TRACKS_PAGE_LIMIT,
          total: items.length,
        });
        return;
      }

      if (result.status !== 401) {
        const message =
          result.status === 0
            ? 'Không thể kết nối máy chủ. Vui lòng thử lại.'
            : result.status === 403
              ? 'Bạn không có quyền truy cập kho tác phẩm.'
              : result.error?.message || 'Không tải được danh sách tác phẩm.';
        setAdminTracksError(message);
      }
    } finally {
      setIsLoadingAdminTracks(false);
      setIsRefreshingAdminTracks(false);
    }
  }, [
    adminTrackKeyword,
    adminTrackStatusFilter,
    adminTrackTypeFilter,
    adminTracksPage,
    authorizedFetch,
    isAdmin,
  ]);

  useEffect(() => {
    if (!isAdmin || activeTab !== 'tab3') return;
    loadAdminTracks({
      page: adminTracksPage,
      status: adminTrackStatusFilter,
      type: adminTrackTypeFilter,
      keyword: adminTrackKeyword,
    });
  }, [
    activeTab,
    adminTrackKeyword,
    adminTrackStatusFilter,
    adminTrackTypeFilter,
    adminTracksPage,
    isAdmin,
    loadAdminTracks,
  ]);

  const handleSearchUsersSubmit = (e) => {
    e.preventDefault();
    const validationError = validateSearchKeyword(userSearchInput);
    if (validationError) {
      setUserSearchValidationError(validationError);
      return;
    }
    setUserSearchValidationError('');
    setUsersSuccess('');
    const nextKeyword = userSearchInput.trim();
    if (nextKeyword === userKeyword && usersPage === 1) {
      loadAdminUsers({ page: 1, role: userRoleFilter, status: userStatusFilter, keyword: nextKeyword }, { isRefresh: true });
      return;
    }
    setUsersPage(1);
    setUserKeyword(nextKeyword);
  };

  const handleResetUserFilters = () => {
    setUserSearchInput('');
    setUserSearchValidationError('');
    setUsersError('');
    setUsersSuccess('');
    setUserRoleFilter('all');
    setUserStatusFilter('all');
    setUserKeyword('');
    setUsersPage(1);
  };

  const openStatusModal = (user, action) => {
    if (togglingUserId !== null) return;
    setStatusTarget({ user, action });
    setStatusModalError('');
  };

  const closeStatusModal = () => {
    if (togglingUserId !== null) return;
    setStatusTarget(null);
    setStatusModalError('');
  };

  const handleConfirmStatusChange = async () => {
    if (!statusTarget || togglingUserId !== null) return;
    const { user, action } = statusTarget;

    setTogglingUserId(user.id);
    setStatusModalError('');
    setUsersError('');
    setUsersSuccess('');

    try {
      const result = await updateAdminUserStatus(authorizedFetch, user.id, action);

      if (result.ok) {
        const msg = result.message || (
          action === 'ban'
            ? `Đã khóa tài khoản #${user.id} (${user.username}).`
            : `Đã mở khóa tài khoản #${user.id} (${user.username}).`
        );
        setUsersSuccess(msg);
        showToast(msg, action === 'ban' ? 'info' : 'success');
        setStatusTarget(null);

        const shouldStepBack =
          userStatusFilter !== 'all' &&
          adminUsers.length <= 1 &&
          usersPage > 1;
        if (shouldStepBack) {
          setUsersPage((p) => Math.max(1, p - 1));
        } else {
          await loadAdminUsers(
            { page: usersPage, role: userRoleFilter, status: userStatusFilter, keyword: userKeyword },
            { isRefresh: true },
          );
        }
        return;
      }

      if (result.status !== 401) {
        const errMsg =
          result.status === 403
            ? result.error?.message || 'Không thể thay đổi trạng thái khóa của chính mình hoặc tài khoản Admin khác.'
            : result.status === 404
              ? result.error?.message || 'Không tìm thấy tài khoản người dùng.'
              : result.status === 0
                ? 'Không thể kết nối máy chủ. Vui lòng thử lại.'
                : result.error?.message || 'Không thể cập nhật trạng thái tài khoản lúc này.';
        setStatusModalError(errMsg);
        showToast(errMsg, 'error');

        if (result.status === 404) {
          setStatusTarget(null);
          await loadAdminUsers(
            { page: usersPage, role: userRoleFilter, status: userStatusFilter, keyword: userKeyword },
            { isRefresh: true },
          );
        }
      }
    } finally {
      setTogglingUserId(null);
    }
  };

  const handleSearchAdminTracksSubmit = (e) => {
    e.preventDefault();
    const validationError = validateSearchKeyword(adminTrackSearchInput);
    if (validationError) {
      setAdminTrackSearchValidationError(validationError);
      return;
    }
    setAdminTrackSearchValidationError('');
    setAdminTracksSuccess('');
    const nextKeyword = adminTrackSearchInput.trim();
    if (nextKeyword === adminTrackKeyword && adminTracksPage === 1) {
      loadAdminTracks(
        { page: 1, status: adminTrackStatusFilter, type: adminTrackTypeFilter, keyword: nextKeyword },
        { isRefresh: true },
      );
      return;
    }
    setAdminTracksPage(1);
    setAdminTrackKeyword(nextKeyword);
  };

  const handleResetAdminTrackFilters = () => {
    setAdminTrackSearchInput('');
    setAdminTrackSearchValidationError('');
    setAdminTracksError('');
    setAdminTracksSuccess('');
    setAdminTrackStatusFilter('all');
    setAdminTrackTypeFilter('all');
    setAdminTrackKeyword('');
    setAdminTracksPage(1);
  };

  const openModerationModal = (track) => {
    if (moderatingTrackId !== null) return;
    setModerationTarget(track);
    setModerationModalError('');
  };

  const closeModerationModal = () => {
    if (moderatingTrackId !== null) return;
    setModerationTarget(null);
    setModerationModalError('');
  };

  const handleConfirmModeration = async () => {
    if (!moderationTarget || moderatingTrackId !== null) return;
    const track = moderationTarget;

    setModeratingTrackId(track.id);
    setModerationModalError('');
    setAdminTracksError('');
    setAdminTracksSuccess('');

    try {
      const result = await deleteAdminTrack(authorizedFetch, track.id);

      if (result.ok) {
        const msg = `Đã gỡ tác phẩm #${track.id} ("${track.title}") khỏi hệ thống.`;
        setAdminTracksSuccess(msg);
        showToast(msg, 'info');
        setModerationTarget(null);

        const shouldStepBack =
          adminTrackStatusFilter === 'active' &&
          adminTracks.length <= 1 &&
          adminTracksPage > 1;
        if (shouldStepBack) {
          setAdminTracksPage((p) => Math.max(1, p - 1));
        } else {
          await loadAdminTracks(
            {
              page: adminTracksPage,
              status: adminTrackStatusFilter,
              type: adminTrackTypeFilter,
              keyword: adminTrackKeyword,
            },
            { isRefresh: true },
          );
        }
        return;
      }

      if (result.status !== 401) {
        const errMsg =
          result.status === 404
            ? 'Tác phẩm không tồn tại hoặc đã bị xóa trước đó.'
            : result.status === 0
              ? 'Không thể kết nối máy chủ. Vui lòng thử lại.'
              : result.error?.message || 'Không thể gỡ tác phẩm lúc này.';
        setModerationModalError(errMsg);
        showToast(errMsg, 'error');

        if (result.status === 404) {
          setModerationTarget(null);
          await loadAdminTracks(
            {
              page: adminTracksPage,
              status: adminTrackStatusFilter,
              type: adminTrackTypeFilter,
              keyword: adminTrackKeyword,
            },
            { isRefresh: true },
          );
        }
      }
    } finally {
      setModeratingTrackId(null);
    }
  };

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

  const totalUsers = usersPagination.total ?? 0;
  const totalUserPages = Math.max(1, Math.ceil(totalUsers / (usersPagination.limit || USERS_PAGE_LIMIT)));
  const hasActiveUserFilters = userRoleFilter !== 'all' || userStatusFilter !== 'all' || Boolean(userKeyword);

  const totalAdminTracks = adminTracksPagination.total ?? 0;
  const totalAdminTrackPages = Math.max(
    1,
    Math.ceil(totalAdminTracks / (adminTracksPagination.limit || ADMIN_TRACKS_PAGE_LIMIT)),
  );
  const hasActiveAdminTrackFilters =
    adminTrackStatusFilter !== 'all' || adminTrackTypeFilter !== 'all' || Boolean(adminTrackKeyword);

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
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Danh sách tài khoản hệ thống ({totalUsers})
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Tìm kiếm theo email hoặc tên hiển thị, lọc vai trò/trạng thái và khóa/mở khóa tài khoản (SCR10 / UC10)
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadAdminUsers(
                { page: usersPage, role: userRoleFilter, status: userStatusFilter, keyword: userKeyword },
                { isRefresh: true },
              )}
              disabled={isLoadingUsers || isRefreshingUsers || togglingUserId !== null}
              className="self-start lg:self-auto px-3 py-1.5 rounded-xl bg-[#181c26] hover:bg-[#222838] border border-[#2a3142] text-xs font-semibold text-gray-200 flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingUsers ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>

          {/* Search & Filters */}
          <div className="bg-[#141720] border border-[#212634] rounded-2xl p-4 space-y-3">
            <form onSubmit={handleSearchUsersSubmit} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={userSearchInput}
                  onChange={(e) => {
                    setUserSearchInput(e.target.value);
                    if (userSearchValidationError) setUserSearchValidationError('');
                  }}
                  placeholder="Tìm theo email hoặc tên hiển thị (hỗ trợ tiếng Việt không dấu)..."
                  aria-label="Tìm kiếm tài khoản"
                  className="w-full rounded-xl border border-[#2a3142] bg-[#0f1219] pl-9 pr-3 py-2 text-xs text-white placeholder-gray-500 focus:border-[#2fd17b]/60 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isLoadingUsers || isRefreshingUsers}
                className="px-4 py-2 rounded-xl bg-[#142e22] hover:bg-[#1e4734] border border-[#2fd17b]/40 text-[#2fd17b] text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Tìm kiếm</span>
              </button>
              {hasActiveUserFilters && (
                <button
                  type="button"
                  onClick={handleResetUserFilters}
                  disabled={isLoadingUsers || isRefreshingUsers}
                  className="px-3 py-2 rounded-xl bg-[#181c26] hover:bg-[#222838] border border-[#2a3142] text-xs font-semibold text-gray-300 disabled:opacity-50"
                >
                  Xóa lọc
                </button>
              )}
            </form>

            {userSearchValidationError && (
              <p className="text-xs text-rose-400 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{userSearchValidationError}</span>
              </p>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-gray-400">Vai trò:</span>
                <div className="flex flex-wrap gap-1 bg-[#161922] p-1 rounded-xl border border-[#242938]">
                  {[
                    { value: 'all', label: 'Tất cả' },
                    { value: 'listener', label: 'Listener' },
                    { value: 'creator', label: 'Creator' },
                    { value: 'admin', label: 'Admin' },
                  ].map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => {
                        setUsersPage(1);
                        setUserRoleFilter(item.value);
                        setUsersSuccess('');
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors
                        ${userRoleFilter === item.value ? 'bg-[#242b3b] text-white' : 'text-gray-400 hover:text-white'}`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-gray-400">Trạng thái:</span>
                <div className="flex flex-wrap gap-1 bg-[#161922] p-1 rounded-xl border border-[#242938]">
                  {[
                    { value: 'all', label: 'Tất cả' },
                    { value: 'active', label: 'Hoạt động' },
                    { value: 'banned', label: 'Đã khóa' },
                  ].map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => {
                        setUsersPage(1);
                        setUserStatusFilter(item.value);
                        setUsersSuccess('');
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors
                        ${userStatusFilter === item.value ? 'bg-[#242b3b] text-white' : 'text-gray-400 hover:text-white'}`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {usersSuccess && (
            <div className="flex items-center gap-2 rounded-xl border border-[#2fd17b]/40 bg-[#142e22] px-4 py-3 text-xs text-[#2fd17b]">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{usersSuccess}</span>
            </div>
          )}

          {usersError && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-xs text-rose-300">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{usersError}</span>
              </div>
              <button
                type="button"
                onClick={() => loadAdminUsers(
                  { page: usersPage, role: userRoleFilter, status: userStatusFilter, keyword: userKeyword },
                  { isRefresh: true },
                )}
                className="px-2.5 py-1 rounded-lg bg-rose-900/60 hover:bg-rose-900 text-rose-200 font-semibold flex-shrink-0"
              >
                Thử lại
              </button>
            </div>
          )}

          <div className="bg-[#141720] border border-[#212634] rounded-2xl overflow-hidden shadow-md">
            <div className="grid grid-cols-12 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-gray-500 border-b border-[#1f2433]">
              <span className="col-span-4">Tài khoản</span>
              <span className="col-span-3">Vai trò & Kênh</span>
              <span className="col-span-3">Trạng thái</span>
              <span className="col-span-2 text-right">Khóa / Mở</span>
            </div>

            {isLoadingUsers ? (
              <div className="py-16 flex items-center justify-center gap-2 text-xs text-gray-400">
                <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
                <span>Đang tải danh sách tài khoản...</span>
              </div>
            ) : adminUsers.length === 0 ? (
              <div className="py-16 text-center text-gray-500 text-xs">
                Không tìm thấy tài khoản nào phù hợp với điều kiện lọc hiện tại.
              </div>
            ) : (
              <div className="divide-y divide-[#1b202c]">
                {adminUsers.map((u) => {
                  const isLocked = Boolean(u.deletedAt);
                  const isSelf = u.id === currentUser.id;
                  const isTargetAdmin = u.role === 'admin';
                  const isUserToggling = togglingUserId === u.id;
                  const isAnyToggling = togglingUserId !== null;

                  return (
                    <div key={u.id} className="grid grid-cols-12 items-center px-5 py-3.5 hover:bg-[#181c26] transition-colors gap-2">
                      <div className="col-span-4 flex items-center gap-3 overflow-hidden">
                        <UserAvatar src={u.avatarUrl} alt={u.username} className="w-8 h-8 rounded-full" />
                        <div className="overflow-hidden">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-mono font-bold text-gray-300 bg-[#1f2433] border border-[#2c3347] px-1.5 py-0.5 rounded">
                              #{u.id}
                            </span>
                            <p className="text-xs font-bold text-white truncate">{u.username}</p>
                          </div>
                          <p className="text-[11px] text-gray-400 truncate mt-0.5">{u.email}</p>
                        </div>
                      </div>

                      <div className="col-span-3 space-y-1 overflow-hidden pr-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border
                            ${u.role === 'admin' ? 'bg-amber-950/60 text-amber-300 border-amber-500/30' : ''}
                            ${u.role === 'creator' ? 'bg-[#142e22] text-[#2fd17b] border-[#2fd17b]/30' : ''}
                            ${u.role === 'listener' ? 'bg-[#1f2433] text-gray-300 border-gray-700' : ''}
                          `}>
                            {u.role}
                          </span>
                          {u.creatorStatus && u.creatorStatus !== 'none' && (
                            <span className="text-[10px] text-gray-400 truncate">
                              • Creator: {u.creatorStatus}
                            </span>
                          )}
                        </div>
                        {u.channelName && (
                          <p className="text-[11px] text-[#2fd17b] truncate">
                            Kênh: {u.channelName}
                          </p>
                        )}
                      </div>

                      <div className="col-span-3 text-xs space-y-1">
                        <div>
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
                        <p className="text-[11px] text-gray-400">
                          {isLocked
                            ? `Khóa lúc: ${formatDateTime(u.deletedAt)}`
                            : u.emailVerifiedAt
                              ? `Tạo: ${formatDateTime(u.createdAt)}`
                              : 'Chưa xác minh email'}
                        </p>
                      </div>

                      <div className="col-span-2 flex items-center justify-end">
                        {isSelf ? (
                          <span className="text-[11px] text-gray-500 italic">Hiện tại</span>
                        ) : isTargetAdmin ? (
                          <span className="text-[11px] text-gray-500 italic">Quản trị viên</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openStatusModal(u, isLocked ? 'unban' : 'ban')}
                            disabled={isAnyToggling}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed
                              ${isLocked
                                ? 'bg-emerald-950/60 text-emerald-400 hover:bg-emerald-900 border border-emerald-500/30'
                                : 'bg-rose-950/60 text-rose-300 hover:bg-rose-900 border border-rose-500/30'}`}
                          >
                            {isUserToggling ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : isLocked ? (
                              <Unlock className="w-3.5 h-3.5" />
                            ) : (
                              <Lock className="w-3.5 h-3.5" />
                            )}
                            <span>{isLocked ? 'Mở khóa' : 'Khóa'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination Footer */}
            {!isLoadingUsers && totalUsers > 0 && (
              <div className="flex items-center justify-between px-5 py-3 border-t border-[#1f2433] bg-[#12151d] text-xs text-gray-400">
                <span>
                  Trang <strong className="text-white">{usersPagination.page}</strong> / {totalUserPages} • Tổng {totalUsers} tài khoản
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setUsersPage((p) => Math.max(1, p - 1))}
                    disabled={usersPage <= 1 || isRefreshingUsers || togglingUserId !== null}
                    className="px-2.5 py-1 rounded-lg bg-[#181c26] hover:bg-[#222838] border border-[#2a3142] text-gray-200 flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Trước</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUsersPage((p) => Math.min(totalUserPages, p + 1))}
                    disabled={usersPage >= totalUserPages || isRefreshingUsers || togglingUserId !== null}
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

      {/* Ban / Unban Confirmation Modal */}
      {statusTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-status-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#262c3b] bg-[#141720] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 id="user-status-modal-title" className="text-base font-bold text-white">
                  {statusTarget.action === 'ban'
                    ? `Xác nhận khóa tài khoản #${statusTarget.user.id}`
                    : `Xác nhận mở khóa tài khoản #${statusTarget.user.id}`}
                </h4>
                <p className="text-xs text-gray-400 mt-1">
                  Tài khoản: <strong className="text-gray-200">{statusTarget.user.username}</strong> ({statusTarget.user.email})
                </p>
              </div>
              <button
                type="button"
                onClick={closeStatusModal}
                disabled={togglingUserId !== null}
                className="text-gray-400 hover:text-white disabled:opacity-50"
                aria-label="Đóng hộp thoại xác nhận"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl border border-[#242938] bg-[#0f1219] p-3.5 text-xs text-gray-300 space-y-1.5">
              {statusTarget.action === 'ban' ? (
                <>
                  <p>
                    Tài khoản sẽ bị đánh dấu khóa mềm và <strong className="text-rose-300">thu hồi toàn bộ phiên đăng nhập ngay lập tức</strong>.
                  </p>
                  {statusTarget.user.role === 'creator' && (
                    <p className="text-amber-300/90">
                      Với tài khoản Creator, các tác phẩm đang hiển thị sẽ tạm ẩn và thứ tự playlist liên quan sẽ được đồng bộ lại trong cùng giao dịch.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p>
                    Tài khoản sẽ được mở khóa và người dùng <strong className="text-emerald-300">cần đăng nhập lại</strong> để tạo phiên mới.
                  </p>
                  {statusTarget.user.role === 'creator' && (
                    <p className="text-gray-400">
                      Với tài khoản Creator, hệ thống chỉ hiển thị lại các tác phẩm chưa bị gỡ riêng và cập nhật lại thứ tự playlist liên quan.
                    </p>
                  )}
                </>
              )}
            </div>

            {statusModalError && (
              <p className="text-xs text-rose-400 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{statusModalError}</span>
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={closeStatusModal}
                disabled={togglingUserId !== null}
                className="px-4 py-2 rounded-xl border border-[#2a3142] bg-[#181c26] hover:bg-[#222838] text-xs font-semibold text-gray-300 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmStatusChange}
                disabled={togglingUserId !== null}
                className={`px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed
                  ${statusTarget.action === 'ban'
                    ? 'border-rose-500/40 bg-rose-950/70 hover:bg-rose-900 text-rose-200'
                    : 'border-emerald-500/40 bg-emerald-950/70 hover:bg-emerald-900 text-emerald-200'}`}
              >
                {togglingUserId === statusTarget.user.id ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang xử lý...</span>
                  </>
                ) : statusTarget.action === 'ban' ? (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>Xác nhận khóa</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Xác nhận mở khóa</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Moderation Confirmation Modal */}
      {moderationTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="moderation-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-[#141720] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 id="moderation-modal-title" className="text-base font-bold text-white">
                  Gỡ tác phẩm vi phạm?
                </h4>
                <p className="text-xs text-gray-400 mt-1">
                  Tác phẩm: <strong className="text-gray-200">{moderationTarget.title}</strong> ({moderationTarget.artist_name})
                </p>
              </div>
              <button
                type="button"
                onClick={closeModerationModal}
                disabled={moderatingTrackId !== null}
                className="text-gray-400 hover:text-white disabled:opacity-50"
                aria-label="Đóng hộp thoại xác nhận"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="rounded-xl border border-[#242938] bg-[#0f1219] p-3.5 text-xs text-gray-300">
              Tác phẩm sẽ bị xóa mềm và ẩn khỏi toàn hệ thống. Hệ thống chưa hỗ trợ khôi phục tác phẩm đã gỡ.
            </p>

            {moderationModalError && (
              <p className="text-xs text-rose-400 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{moderationModalError}</span>
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={closeModerationModal}
                disabled={moderatingTrackId !== null}
                className="px-4 py-2 rounded-xl border border-[#2a3142] bg-[#181c26] hover:bg-[#222838] text-xs font-semibold text-gray-300 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmModeration}
                disabled={moderatingTrackId !== null}
                className="px-4 py-2 rounded-xl border border-rose-500/40 bg-rose-950/70 hover:bg-rose-900 text-xs font-bold text-rose-200 flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {moderatingTrackId === moderationTarget.id ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang xử lý...</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Xác nhận gỡ</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: KIỂM DUYỆT NỘI DUNG [UC11] */}
      {activeTab === 'tab3' && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Kho tác phẩm toàn hệ thống ({totalAdminTracks})
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Tìm kiếm, lọc trạng thái/loại và gỡ tác phẩm vi phạm (SCR10 / UC11)
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadAdminTracks(
                {
                  page: adminTracksPage,
                  status: adminTrackStatusFilter,
                  type: adminTrackTypeFilter,
                  keyword: adminTrackKeyword,
                },
                { isRefresh: true },
              )}
              disabled={isLoadingAdminTracks || isRefreshingAdminTracks || moderatingTrackId !== null}
              className="self-start lg:self-auto px-3 py-1.5 rounded-xl bg-[#181c26] hover:bg-[#222838] border border-[#2a3142] text-xs font-semibold text-gray-200 flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingAdminTracks ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>

          {/* Search & Filters */}
          <div className="bg-[#141720] border border-[#212634] rounded-2xl p-4 space-y-3">
            <form onSubmit={handleSearchAdminTracksSubmit} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={adminTrackSearchInput}
                  onChange={(e) => {
                    setAdminTrackSearchInput(e.target.value);
                    if (adminTrackSearchValidationError) setAdminTrackSearchValidationError('');
                  }}
                  placeholder="Tìm theo tiêu đề hoặc nghệ sĩ..."
                  aria-label="Tìm kiếm tác phẩm"
                  className="w-full rounded-xl border border-[#2a3142] bg-[#0f1219] pl-9 pr-3 py-2 text-xs text-white placeholder-gray-500 focus:border-[#2fd17b]/60 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isLoadingAdminTracks || isRefreshingAdminTracks}
                className="px-4 py-2 rounded-xl bg-[#142e22] hover:bg-[#1e4734] border border-[#2fd17b]/40 text-[#2fd17b] text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Tìm kiếm</span>
              </button>
              {hasActiveAdminTrackFilters && (
                <button
                  type="button"
                  onClick={handleResetAdminTrackFilters}
                  disabled={isLoadingAdminTracks || isRefreshingAdminTracks}
                  className="px-3 py-2 rounded-xl bg-[#181c26] hover:bg-[#222838] border border-[#2a3142] text-xs font-semibold text-gray-300 disabled:opacity-50"
                >
                  Xóa lọc
                </button>
              )}
            </form>

            {adminTrackSearchValidationError && (
              <p className="text-xs text-rose-400 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{adminTrackSearchValidationError}</span>
              </p>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-gray-400">Trạng thái:</span>
                <div className="flex flex-wrap gap-1 bg-[#161922] p-1 rounded-xl border border-[#242938]">
                  {[
                    { value: 'all', label: 'Tất cả' },
                    { value: 'active', label: 'Đang hiển thị' },
                    { value: 'deleted', label: 'Đã gỡ' },
                  ].map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => {
                        setAdminTracksPage(1);
                        setAdminTrackStatusFilter(item.value);
                        setAdminTracksSuccess('');
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors
                        ${adminTrackStatusFilter === item.value ? 'bg-[#242b3b] text-white' : 'text-gray-400 hover:text-white'}`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-gray-400">Loại:</span>
                <div className="flex flex-wrap gap-1 bg-[#161922] p-1 rounded-xl border border-[#242938]">
                  {[
                    { value: 'all', label: 'Tất cả' },
                    { value: 'music', label: 'Bài hát' },
                    { value: 'podcast', label: 'Podcast' },
                  ].map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => {
                        setAdminTracksPage(1);
                        setAdminTrackTypeFilter(item.value);
                        setAdminTracksSuccess('');
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors
                        ${adminTrackTypeFilter === item.value ? 'bg-[#242b3b] text-white' : 'text-gray-400 hover:text-white'}`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {adminTracksSuccess && (
            <div className="flex items-center gap-2 rounded-xl border border-[#2fd17b]/40 bg-[#142e22] px-4 py-3 text-xs text-[#2fd17b]">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{adminTracksSuccess}</span>
            </div>
          )}

          {adminTracksError && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-xs text-rose-300">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{adminTracksError}</span>
              </div>
              <button
                type="button"
                onClick={() => loadAdminTracks(
                  {
                    page: adminTracksPage,
                    status: adminTrackStatusFilter,
                    type: adminTrackTypeFilter,
                    keyword: adminTrackKeyword,
                  },
                  { isRefresh: true },
                )}
                className="px-2.5 py-1 rounded-lg bg-rose-900/60 hover:bg-rose-900 text-rose-200 font-semibold flex-shrink-0"
              >
                Thử lại
              </button>
            </div>
          )}

          <div className="bg-[#141720] border border-[#212634] rounded-2xl overflow-hidden shadow-md">
            <div className="grid grid-cols-12 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-gray-500 border-b border-[#1f2433]">
              <span className="col-span-5">Tác phẩm & Nghệ sĩ</span>
              <span className="col-span-3">Thể loại & Loại</span>
              <span className="col-span-2">Trạng thái</span>
              <span className="col-span-2 text-right">Kiểm duyệt</span>
            </div>

            {isLoadingAdminTracks ? (
              <div className="py-16 flex items-center justify-center gap-2 text-xs text-gray-400">
                <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
                <span>Đang tải kho tác phẩm...</span>
              </div>
            ) : adminTracks.length === 0 ? (
              <div className="py-16 text-center text-gray-500 text-xs">
                Không tìm thấy tác phẩm nào phù hợp với điều kiện lọc hiện tại.
              </div>
            ) : (
              <div className="divide-y divide-[#1b202c]">
                {adminTracks.map((t) => {
                  const isViolation = Boolean(t.deleted_at);
                  const isCreatorLocked = Boolean(t.creator?.deletedAt);
                  const isModerating = moderatingTrackId === t.id;

                  return (
                    <div key={t.id} className="grid grid-cols-12 items-center px-5 py-3.5 hover:bg-[#181c26] transition-colors">
                      <div className="col-span-5 flex items-center gap-3 overflow-hidden">
                        <img src={t.cover_image_path} alt={t.title} className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />
                        <div className="overflow-hidden">
                          <p className="text-xs font-bold text-white truncate">{t.title}</p>
                          <p className="text-[11px] text-gray-400 truncate">
                            {t.artist_name}
                            {isCreatorLocked && (
                              <span className="text-amber-300/90"> • Tài khoản chủ đã bị khóa</span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="col-span-3 text-xs text-gray-300">
                        {t.genre_name || 'Khác'} <span className="text-[10px] text-gray-500">({t.track_type === 'podcast' ? 'podcast' : 'music'})</span>
                      </div>

                      <div className="col-span-2 text-xs">
                        {isViolation ? (
                          <span className="text-[10px] font-bold text-rose-400 bg-rose-950/60 border border-rose-500/30 px-2 py-0.5 rounded">
                            Đã gỡ / Vi phạm
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 rounded">
                            Đang hiển thị
                          </span>
                        )}
                      </div>

                      <div className="col-span-2 flex items-center justify-end">
                        {isViolation ? (
                          <span
                            className="text-[11px] text-gray-500 italic"
                            title="API chưa hỗ trợ khôi phục tác phẩm đã gỡ"
                          >
                            Không hỗ trợ khôi phục
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openModerationModal(t)}
                            disabled={moderatingTrackId !== null}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors bg-rose-950/60 text-rose-300 hover:bg-rose-900 border border-rose-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isModerating ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            )}
                            <span>Gỡ vi phạm</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination Footer */}
            {!isLoadingAdminTracks && totalAdminTracks > 0 && (
              <div className="flex items-center justify-between px-5 py-3 border-t border-[#1f2433] bg-[#12151d] text-xs text-gray-400">
                <span>
                  Trang <strong className="text-white">{adminTracksPagination.page}</strong> / {totalAdminTrackPages} • Tổng {totalAdminTracks} tác phẩm
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAdminTracksPage((p) => Math.max(1, p - 1))}
                    disabled={adminTracksPage <= 1 || isRefreshingAdminTracks || moderatingTrackId !== null}
                    className="px-2.5 py-1 rounded-lg bg-[#181c26] hover:bg-[#222838] border border-[#2a3142] text-gray-200 flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Trước</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTracksPage((p) => Math.min(totalAdminTrackPages, p + 1))}
                    disabled={adminTracksPage >= totalAdminTrackPages || isRefreshingAdminTracks || moderatingTrackId !== null}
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
    </div>
  );
};
