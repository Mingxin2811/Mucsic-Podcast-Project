import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Sparkles,
  CheckCircle2,
  Clock,
  AlertCircle,
  Upload,
  LayoutDashboard,
  Lock,
  RefreshCw,
  Loader2,
  ChevronLeft,
  ChevronRight,
  History,
  Save,
  ShieldCheck,
  Camera,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { UserAvatar } from '../components/common/UserAvatar';
import { AvatarCropModal } from '../components/common/AvatarCropModal';
import { ChangePasswordModal } from '../components/auth/ChangePasswordModal';
import {
  resetCurrentUserAvatar,
  uploadCurrentUserAvatar,
} from '../api/services/auth';
import {
  fetchMyCreatorApplications,
  submitCreatorApplication,
  updateCreatorChannel,
} from '../api/services/creator';
import { ROUTES } from '../router/routes';

const HISTORY_PAGE_LIMIT = 5;
const DEFAULT_AVATAR_URL = '/uploads/images/default-avatar.png';
const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_AVATAR_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png']);
const ALLOWED_AVATAR_EXT_PATTERN = /\.(jpe?g|png)$/i;

const ACTIVITY_FIELD_OPTIONS = [
  'Âm nhạc Độc lập',
  'Pop Ballad & V-Pop',
  'Rap & Hip-hop',
  'Podcast & Talkshow',
  'Khởi nghiệp & Kinh doanh',
];

const STATUS_META = {
  none: {
    label: 'Chưa đăng ký',
    badgeClass: 'bg-[#1f2433] text-gray-300 border-[#2d3448]',
  },
  pending: {
    label: 'Đang chờ duyệt',
    badgeClass: 'bg-amber-950/50 text-amber-300 border-amber-500/40',
  },
  approved: {
    label: 'Đã phê duyệt',
    badgeClass: 'bg-[#142e22] text-[#2fd17b] border-[#2fd17b]/40',
  },
  rejected: {
    label: 'Bị từ chối',
    badgeClass: 'bg-rose-950/50 text-rose-300 border-rose-500/40',
  },
};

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

function formatDateOnly(isoString) {
  if (!isoString) return '—';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function mapFieldErrors(result, fieldMap) {
  const mapped = {};
  if (Array.isArray(result?.error?.details?.fields)) {
    for (const item of result.error.details.fields) {
      const target = fieldMap[item.field];
      if (target) {
        mapped[target] = item.reason;
      }
    }
  }
  return mapped;
}

export const SCR12_UserProfile = () => {
  const navigate = useNavigate();
  const {
    currentUser,
    authorizedFetch,
    refreshCurrentUser,
    updateCurrentUser,
    showToast,
    openModal,
  } = useAuth();

  // Application & channel state from GET /api/creator-applications/me
  const [creatorData, setCreatorData] = useState({
    creatorStatus: currentUser?.creatorStatus || 'none',
    channel: null,
    applications: [],
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: HISTORY_PAGE_LIMIT,
    total: 0,
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  // Submit Creator application form state (POST /api/creator-applications)
  const [appChannelName, setAppChannelName] = useState('');
  const [appActivityField, setAppActivityField] = useState(ACTIVITY_FIELD_OPTIONS[0]);
  const [appBio, setAppBio] = useState('');
  const [appErrors, setAppErrors] = useState({});
  const [isSubmittingApp, setIsSubmittingApp] = useState(false);

  // Edit approved channel form state (PATCH /api/creator/channel)
  const [editChannelName, setEditChannelName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editErrors, setEditErrors] = useState({});
  const [isUpdatingChannel, setIsUpdatingChannel] = useState(false);

  // Change password modal (POST /api/auth/change-password)
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);

  // Avatar upload / reset state (PATCH /api/auth/me/avatar)
  const avatarInputRef = useRef(null);
  const [selectedAvatarFile, setSelectedAvatarFile] = useState(null);
  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [avatarError, setAvatarError] = useState('');
  const [cropError, setCropError] = useState('');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isResettingAvatar, setIsResettingAvatar] = useState(false);

  const closeCropModal = useCallback(() => {
    setIsCropModalOpen(false);
    setSelectedAvatarFile(null);
    setCropError('');
    if (avatarInputRef.current) {
      avatarInputRef.current.value = '';
    }
  }, []);

  const handleAvatarFileChange = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setAvatarError('');
    setCropError('');

    const hasAllowedExt = ALLOWED_AVATAR_EXT_PATTERN.test(file.name || '');
    const hasAllowedMime = !file.type || ALLOWED_AVATAR_MIMES.has(file.type.toLowerCase());
    if (!hasAllowedExt || !hasAllowedMime) {
      setAvatarError('Chỉ chấp nhận ảnh đại diện định dạng JPG hoặc PNG.');
      return;
    }

    if (file.size > AVATAR_MAX_BYTES) {
      setAvatarError('Ảnh đại diện vượt quá giới hạn tối đa 5 MiB.');
      return;
    }

    setSelectedAvatarFile(file);
    setIsCropModalOpen(true);
  };

  const resolveAvatarErrorMessage = (result, fallback) => {
    if (result.status === 0) {
      return 'Không kết nối được máy chủ. Vui lòng thử lại.';
    }
    if (result.status === 413 || result.error?.code === 'PAYLOAD_TOO_LARGE') {
      return result.error?.message || 'Ảnh đại diện vượt quá giới hạn tối đa 5 MiB.';
    }
    if (result.status === 415 || result.error?.code === 'UNSUPPORTED_MEDIA_TYPE') {
      return result.error?.message || 'Định dạng ảnh không được hỗ trợ. Vui lòng chọn JPG hoặc PNG.';
    }
    if (result.status === 400 || result.error?.code === 'VALIDATION_ERROR') {
      const firstFieldReason = result.error?.details?.fields?.[0]?.reason;
      return firstFieldReason || result.error?.message || 'Tệp ảnh không hợp lệ. Vui lòng chọn ảnh khác.';
    }
    if (result.status === 403 || result.error?.code === 'FORBIDDEN') {
      return result.error?.message || 'Yêu cầu bị từ chối do phiên bảo mật không hợp lệ. Vui lòng thử lại.';
    }
    if (result.status === 503 || result.error?.code === 'SERVICE_UNAVAILABLE') {
      return result.error?.message || 'Dịch vụ xử lý ảnh đang bận. Vui lòng thử lại sau ít giây.';
    }
    return result.error?.message || fallback;
  };

  const handleUploadAvatar = async (croppedFile) => {
    if (!croppedFile || isUploadingAvatar || isResettingAvatar) return;

    setIsUploadingAvatar(true);
    setCropError('');
    setAvatarError('');
    try {
      const result = await uploadCurrentUserAvatar(authorizedFetch, croppedFile);
      if (result.status === 401) {
        closeCropModal();
        return;
      }

      if (result.ok && result.data) {
        updateCurrentUser(result.data);
        closeCropModal();
        showToast(result.message || 'Cập nhật ảnh đại diện thành công.', 'success');
        return;
      }

      setCropError(resolveAvatarErrorMessage(result, 'Không thể cập nhật ảnh đại diện lúc này.'));
    } catch {
      setCropError('Đã xảy ra lỗi khi tải lên ảnh đại diện.');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleResetAvatar = async () => {
    if (isUploadingAvatar || isResettingAvatar) return;

    setIsResettingAvatar(true);
    setAvatarError('');
    try {
      const result = await resetCurrentUserAvatar(authorizedFetch);
      if (result.status === 401) return;

      if (result.ok && result.data) {
        updateCurrentUser(result.data);
        closeCropModal();
        showToast(result.message || 'Đặt lại ảnh đại diện mặc định thành công.', 'success');
        return;
      }

      setAvatarError(resolveAvatarErrorMessage(result, 'Không thể đặt lại ảnh đại diện mặc định.'));
    } catch {
      setAvatarError('Đã xảy ra lỗi khi đặt lại ảnh đại diện.');
    } finally {
      setIsResettingAvatar(false);
    }
  };

  const loadCreatorProfile = useCallback(async ({
    page = currentPage,
    syncUser = false,
    silent = false,
  } = {}) => {
    if (!currentUser) return;
    if (!silent) {
      setIsLoadingData(true);
    }
    setLoadError('');

    try {
      const [appResult] = await Promise.all([
        fetchMyCreatorApplications(authorizedFetch, { page, limit: HISTORY_PAGE_LIMIT }),
        syncUser ? refreshCurrentUser({ silent: true }) : Promise.resolve(null),
      ]);

      if (appResult.status === 401) {
        return;
      }

      if (appResult.ok && appResult.data) {
        const nextStatus = appResult.data.creatorStatus || 'none';
        const nextChannel = appResult.data.channel || null;
        const nextApplications = Array.isArray(appResult.data.applications)
          ? appResult.data.applications
          : [];

        setCreatorData({
          creatorStatus: nextStatus,
          channel: nextChannel,
          applications: nextApplications,
        });
        setPagination(
          appResult.pagination || {
            page,
            limit: HISTORY_PAGE_LIMIT,
            total: nextApplications.length,
          },
        );

        if (nextChannel) {
          setEditChannelName(nextChannel.channelName || '');
          setEditBio(nextChannel.bio || '');
        }
        return;
      }

      setLoadError(
        appResult.status === 0
          ? 'Không kết nối được máy chủ để tải hồ sơ Creator.'
          : appResult.error?.message || 'Không thể tải thông tin hồ sơ Creator.',
      );
    } catch {
      setLoadError('Đã xảy ra lỗi khi tải dữ liệu hồ sơ Creator.');
    } finally {
      setIsLoadingData(false);
    }
  }, [authorizedFetch, currentPage, currentUser, refreshCurrentUser]);

  useEffect(() => {
    if (!currentUser?.id) return;
    loadCreatorProfile({ page: currentPage, syncUser: true });
  }, [currentUser?.id, currentPage]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleManualRefresh = async () => {
    if (isRefreshing || !currentUser) return;
    setIsRefreshing(true);
    try {
      await loadCreatorProfile({ page: currentPage, syncUser: true, silent: true });
      showToast('Đã đồng bộ trạng thái tài khoản và hồ sơ Creator.', 'info');
    } finally {
      setIsRefreshing(false);
    }
  };

  if (!currentUser) {
    return (
      <div className="py-20 text-center space-y-4 max-w-md mx-auto">
        <User className="w-16 h-16 text-gray-600 mx-auto" />
        <h2 className="text-xl font-bold text-white">Yêu cầu đăng nhập</h2>
        <p className="text-xs text-gray-400">
          Vui lòng đăng nhập để xem thông tin hồ sơ và quản lý tài khoản của bạn.
        </p>
        <button
          onClick={() => openModal('login')}
          className="px-6 py-2.5 rounded-xl bg-[#2fd17b] text-black font-extrabold text-xs shadow-brand-glow"
        >
          Đăng nhập ngay
        </button>
      </div>
    );
  }

  const creatorStatus = creatorData.creatorStatus || currentUser.creatorStatus || 'none';
  const statusMeta = STATUS_META[creatorStatus] || STATUS_META.none;
  const applications = creatorData.applications || [];
  const latestApplication = applications[0] || null;
  const channelInfo = creatorData.channel || (
    currentUser.channelName
      ? { channelName: currentUser.channelName, bio: currentUser.bio ?? null }
      : null
  );
  const avatarSrc = currentUser.avatarUrl || currentUser.avatar_url;
  const isDefaultAvatar = !avatarSrc || avatarSrc === DEFAULT_AVATAR_URL;
  const isAvatarBusy = isUploadingAvatar || isResettingAvatar;
  const totalPages = Math.max(1, Math.ceil((pagination.total || 0) / (pagination.limit || HISTORY_PAGE_LIMIT)));

  const isCreatorRole = currentUser.role === 'creator';
  const isAdminRole = currentUser.role === 'admin';
  const isListenerRole = currentUser.role === 'listener';

  const validateApplicationForm = () => {
    const nextErrors = {};
    const trimmedName = appChannelName.trim();
    const trimmedField = appActivityField.trim();
    const trimmedBio = appBio.trim();

    const nameLen = Array.from(trimmedName).length;
    if (nameLen < 2 || nameLen > 100) {
      nextErrors.channelName = 'Tên kênh phải có từ 2 đến 100 ký tự.';
    }

    const fieldLen = Array.from(trimmedField).length;
    if (fieldLen < 2 || fieldLen > 100) {
      nextErrors.activityField = 'Lĩnh vực hoạt động phải có từ 2 đến 100 ký tự.';
    }

    if (Array.from(trimmedBio).length > 1000) {
      nextErrors.bio = 'Giới thiệu kênh tối đa 1.000 ký tự.';
    }

    setAppErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmitApplication = async (event) => {
    event.preventDefault();
    if (isSubmittingApp || !validateApplicationForm()) return;

    setIsSubmittingApp(true);
    setAppErrors({});

    try {
      const result = await submitCreatorApplication(authorizedFetch, {
        channelName: appChannelName,
        activityField: appActivityField,
        bio: appBio,
      });

      if (result.status === 401) return;

      if (result.ok && result.data) {
        setAppChannelName('');
        setAppBio('');
        setCurrentPage(1);
        await loadCreatorProfile({ page: 1, syncUser: true, silent: true });
        showToast('Đã nộp hồ sơ đăng ký Creator. Hồ sơ đang chờ Admin xét duyệt.', 'success');
        return;
      }

      const code = result.error?.code;
      if (result.status === 400 || code === 'VALIDATION_ERROR') {
        const fieldErrors = mapFieldErrors(result, {
          'body.channelName': 'channelName',
          'body.activityField': 'activityField',
          'body.bio': 'bio',
        });
        setAppErrors({
          ...fieldErrors,
          form: result.error?.message || 'Thông tin hồ sơ chưa hợp lệ. Vui lòng kiểm tra lại.',
        });
        return;
      }

      if (result.status === 409 || code === 'CONFLICT') {
        setAppErrors({
          form: result.error?.message || 'Bạn đang có hồ sơ chờ xét duyệt hoặc đã được duyệt.',
        });
        await loadCreatorProfile({ page: 1, syncUser: true, silent: true });
        return;
      }

      if (result.status === 403 || code === 'FORBIDDEN') {
        setAppErrors({
          form: result.error?.message || 'Bạn không có quyền nộp hồ sơ Creator lúc này.',
        });
        return;
      }

      setAppErrors({
        form: result.status === 0
          ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
          : result.error?.message || 'Không thể nộp hồ sơ Creator lúc này.',
      });
    } catch {
      setAppErrors({ form: 'Đã xảy ra lỗi khi gửi hồ sơ Creator.' });
    } finally {
      setIsSubmittingApp(false);
    }
  };

  const validateChannelEditForm = () => {
    const nextErrors = {};
    const trimmedName = editChannelName.trim();
    const trimmedBio = editBio.trim();

    const nameLen = Array.from(trimmedName).length;
    if (nameLen < 2 || nameLen > 100) {
      nextErrors.channelName = 'Tên kênh phải có từ 2 đến 100 ký tự.';
    }

    if (Array.from(trimmedBio).length > 1000) {
      nextErrors.bio = 'Giới thiệu kênh tối đa 1.000 ký tự.';
    }

    const currentName = channelInfo?.channelName || '';
    const currentBio = channelInfo?.bio || '';
    if (trimmedName === currentName && trimmedBio === currentBio) {
      nextErrors.form = 'Chưa có thay đổi nào so với thông tin kênh hiện tại.';
    }

    setEditErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleUpdateChannel = async (event) => {
    event.preventDefault();
    if (isUpdatingChannel || !validateChannelEditForm()) return;

    setIsUpdatingChannel(true);
    setEditErrors({});

    try {
      const result = await updateCreatorChannel(authorizedFetch, {
        channelName: editChannelName,
        bio: editBio,
      });

      if (result.status === 401) return;

      if (result.ok && result.data) {
        setCreatorData((prev) => ({
          ...prev,
          channel: result.data,
        }));
        setEditChannelName(result.data.channelName || '');
        setEditBio(result.data.bio || '');
        await refreshCurrentUser({ silent: true });
        showToast('Đã cập nhật thông tin kênh Creator thành công.', 'success');
        return;
      }

      const code = result.error?.code;
      if (result.status === 400 || code === 'VALIDATION_ERROR') {
        const fieldErrors = mapFieldErrors(result, {
          'body.channelName': 'channelName',
          'body.bio': 'bio',
        });
        setEditErrors({
          ...fieldErrors,
          form: result.error?.message || 'Thông tin kênh chưa hợp lệ.',
        });
        return;
      }

      if (result.status === 403 || code === 'FORBIDDEN') {
        setEditErrors({
          form: result.error?.message || 'Chỉ tài khoản có quyền Creator mới được sửa thông tin kênh.',
        });
        await refreshCurrentUser({ silent: true });
        return;
      }

      setEditErrors({
        form: result.status === 0
          ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
          : result.error?.message || 'Không thể cập nhật thông tin kênh.',
      });
    } catch {
      setEditErrors({ form: 'Đã xảy ra lỗi khi cập nhật thông tin kênh.' });
    } finally {
      setIsUpdatingChannel(false);
    }
  };

  return (
    <div className="space-y-8 pb-16 max-w-5xl mx-auto">
      {/* Profile Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <User className="w-6 h-6 text-[#2fd17b]" />
            <span>Hồ Sơ Cá Nhân & Không Gian Creator</span>
          </h1>
          <p className="text-xs text-gray-400 mt-0.5">
            Quản lý tài khoản, đổi mật khẩu, nộp hồ sơ và theo dõi xét duyệt Creator (UC12 / UC02)
          </p>
        </div>

        <button
          type="button"
          onClick={handleManualRefresh}
          disabled={isRefreshing || isLoadingData}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#181c27] hover:bg-[#202636] border border-[#272e40] text-xs font-semibold text-gray-200 transition-colors disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#2fd17b] ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>Làm mới trạng thái</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Account Info Card */}
        <div className="bg-[#141720] border border-[#212634] rounded-3xl p-6 shadow-md space-y-6 h-fit">
          <div className="text-center space-y-3">
            <div className="relative w-24 h-24 mx-auto group">
              <UserAvatar
                src={avatarSrc}
                alt={currentUser.username}
                className="w-full h-full rounded-full border-2 border-[#2fd17b]/60 shadow-lg"
                iconClassName="w-10 h-10 text-[#2fd17b]"
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={isAvatarBusy}
                title="Chọn ảnh đại diện mới"
                aria-label="Chọn ảnh đại diện mới"
                className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#2fd17b] hover:bg-[#28b86c] text-black border-2 border-[#141720] shadow-md flex items-center justify-center transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isUploadingAvatar ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                onChange={handleAvatarFileChange}
                disabled={isAvatarBusy}
                className="hidden"
              />
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={isAvatarBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b202c] hover:bg-[#222838] border border-[#2a3144] text-gray-200 text-[11px] font-semibold transition-colors disabled:opacity-60"
                >
                  <Camera className="w-3.5 h-3.5 text-[#2fd17b]" />
                  <span>Đổi ảnh đại diện</span>
                </button>
                {!isDefaultAvatar && (
                  <button
                    type="button"
                    onClick={handleResetAvatar}
                    disabled={isAvatarBusy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b202c] hover:bg-rose-950/30 border border-[#2a3144] hover:border-rose-500/40 text-gray-300 hover:text-rose-300 text-[11px] font-semibold transition-colors disabled:opacity-60"
                  >
                    {isResettingAvatar ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5" />
                    )}
                    <span>Đặt lại mặc định</span>
                  </button>
                )}
              </div>

              <p className="text-[10px] text-gray-500">
                JPG hoặc PNG · Tối đa 5 MiB · Cắt xén theo khung tròn 512×512
              </p>

              {avatarError && (
                <p role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-[11px] text-rose-300 text-left">
                  {avatarError}
                </p>
              )}
            </div>

            <div>
              <h2 className="text-lg font-extrabold text-white">{currentUser.username}</h2>
              <p className="text-xs text-gray-400 break-all">{currentUser.email}</p>
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#2fd17b] bg-[#142e22] px-3 py-1 rounded-full border border-[#2fd17b]/30">
                Vai trò: {currentUser.role}
              </span>
              <span className={`text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full border ${statusMeta.badgeClass}`}>
                Creator: {creatorStatus}
              </span>
            </div>
          </div>

          <div className="border-t border-[#1f2433] pt-4 space-y-3 text-xs">
            <div className="flex justify-between text-gray-400">
              <span>Mã tài khoản:</span>
              <span className="font-mono text-white">#{currentUser.id}</span>
            </div>
            <div className="flex justify-between text-gray-400">
              <span>Ngày tham gia:</span>
              <span className="text-white">{formatDateOnly(currentUser.createdAt)}</span>
            </div>
            <div className="flex justify-between text-gray-400">
              <span>Trạng thái hồ sơ:</span>
              <span className="font-semibold text-white">{statusMeta.label}</span>
            </div>
            {channelInfo?.channelName && (
              <div className="flex justify-between gap-3 text-gray-400">
                <span className="shrink-0">Kênh hiện tại:</span>
                <span className="font-semibold text-[#2fd17b] text-right truncate">
                  {channelInfo.channelName}
                </span>
              </div>
            )}
          </div>

          <div className="border-t border-[#1f2433] pt-4">
            <button
              type="button"
              onClick={() => setIsChangePasswordOpen(true)}
              className="w-full py-2.5 rounded-xl bg-[#1b202c] hover:bg-[#222838] border border-[#252b3b] text-xs font-semibold text-gray-200 flex items-center justify-center gap-2 transition-colors"
            >
              <Lock className="w-4 h-4 text-amber-400" />
              <span>Đổi mật khẩu tài khoản</span>
            </button>
          </div>
        </div>

        {/* Right Column: Creator Hub + History */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-[#141720] border border-[#212634] rounded-3xl p-6 sm:p-8 shadow-md">
            <div className="pb-4 border-b border-[#1f2433] mb-6">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#2fd17b]" />
                <h3 className="text-base font-extrabold text-white">Không Gian Nhà Sáng Tạo (Creator Hub)</h3>
              </div>
              <p className="text-xs text-gray-400 mt-1">
                Dành cho nghệ sĩ, podcast host đăng ký và quản lý kênh xuất bản nội dung
              </p>
            </div>

            {isLoadingData ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3 text-xs text-gray-400">
                <Loader2 className="w-6 h-6 animate-spin text-[#2fd17b]" />
                <span>Đang tải thông tin Creator từ máy chủ...</span>
              </div>
            ) : loadError ? (
              <div className="p-5 rounded-2xl bg-rose-950/30 border border-rose-500/40 space-y-3">
                <div className="flex items-center gap-2 text-rose-400 text-sm font-bold">
                  <AlertCircle className="w-5 h-5 shrink-0" />
                  <span>Không tải được dữ liệu Creator</span>
                </div>
                <p className="text-xs text-gray-300">{loadError}</p>
                <button
                  type="button"
                  onClick={() => loadCreatorProfile({ page: currentPage, syncUser: true })}
                  className="px-4 py-2 rounded-xl bg-[#202534] hover:bg-[#282e3f] text-xs font-bold text-white"
                >
                  Thử lại
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {/* CASE 1: Role = creator (approved Creator) */}
                {isCreatorRole && (
                  <div className="space-y-6">
                    <div className="p-5 rounded-2xl bg-gradient-to-r from-[#142e22] to-[#121f1a] border border-[#2fd17b]/40 space-y-2">
                      <div className="flex items-center gap-2 text-[#2fd17b] font-bold text-sm">
                        <CheckCircle2 className="w-5 h-5" />
                        <span>Kênh Nhà Sáng Tạo Đã Được Phê Duyệt</span>
                      </div>
                      <h4 className="text-xl font-extrabold text-white">
                        {channelInfo?.channelName || currentUser.username}
                      </h4>
                      <p className="text-xs text-gray-300 leading-relaxed">
                        {channelInfo?.bio || 'Chưa có giới thiệu kênh. Bạn có thể cập nhật thông tin kênh bên dưới.'}
                      </p>
                      <p className="text-[11px] text-[#2fd17b]/80 pt-1">
                        Lưu ý: Chỉnh sửa kênh chỉ cập nhật thông tin hiển thị hiện tại, không làm thay đổi hồ sơ gốc lúc nộp hay quyền tài khoản.
                      </p>
                    </div>

                    {/* Edit Channel Form (PATCH /api/creator/channel) */}
                    <form onSubmit={handleUpdateChannel} noValidate className="p-5 rounded-2xl bg-[#161a24] border border-[#232838] space-y-4">
                      <h5 className="text-sm font-bold text-white">Cập nhật thông tin kênh hiện tại</h5>

                      {editErrors.form && (
                        <p role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-300">
                          {editErrors.form}
                        </p>
                      )}

                      <div>
                        <label htmlFor="edit-channel-name" className="block text-xs font-semibold text-gray-300 mb-1.5">
                          Tên kênh hiện tại (2–100 ký tự) *
                        </label>
                        <input
                          id="edit-channel-name"
                          type="text"
                          value={editChannelName}
                          onChange={(e) => {
                            setEditChannelName(e.target.value);
                            setEditErrors((prev) => ({ ...prev, channelName: '', form: '' }));
                          }}
                          disabled={isUpdatingChannel}
                          maxLength={100}
                          placeholder="Nhập tên kênh"
                          className="w-full bg-[#1b1f2b] border border-[#272d3e] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#2fd17b] disabled:opacity-60"
                        />
                        {editErrors.channelName && (
                          <p className="mt-1 text-[11px] text-rose-400">{editErrors.channelName}</p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="edit-channel-bio" className="block text-xs font-semibold text-gray-300 mb-1.5">
                          Giới thiệu kênh (tối đa 1.000 ký tự, để trống để xóa)
                        </label>
                        <textarea
                          id="edit-channel-bio"
                          rows={3}
                          value={editBio}
                          onChange={(e) => {
                            setEditBio(e.target.value);
                            setEditErrors((prev) => ({ ...prev, bio: '', form: '' }));
                          }}
                          disabled={isUpdatingChannel}
                          maxLength={1000}
                          placeholder="Giới thiệu ngắn về kênh sáng tạo của bạn..."
                          className="w-full bg-[#1b1f2b] border border-[#272d3e] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#2fd17b] disabled:opacity-60"
                        />
                        {editErrors.bio && (
                          <p className="mt-1 text-[11px] text-rose-400">{editErrors.bio}</p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={isUpdatingChannel}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#2fd17b] hover:bg-[#28b86c] text-black font-extrabold text-xs transition-all disabled:opacity-60"
                      >
                        {isUpdatingChannel ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Đang lưu thay đổi...</span>
                          </>
                        ) : (
                          <>
                            <Save className="w-4 h-4" />
                            <span>Lưu thông tin kênh</span>
                          </>
                        )}
                      </button>
                    </form>

                    {/* Creator Workspace Shortcuts */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <button
                        type="button"
                        onClick={() => navigate(ROUTES.CREATOR_STUDIO)}
                        className="p-5 rounded-2xl bg-[#161922] hover:bg-[#1c212e] border border-[#262c3b] text-left space-y-2 group transition-all"
                      >
                        <LayoutDashboard className="w-6 h-6 text-[#2fd17b] group-hover:scale-110 transition-transform" />
                        <h5 className="text-sm font-bold text-white">Creator Studio</h5>
                        <p className="text-xs text-gray-400">Xem danh sách tác phẩm, lượt nghe và quản lý nội dung</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate(ROUTES.CREATOR_UPLOAD)}
                        className="p-5 rounded-2xl bg-[#161922] hover:bg-[#1c212e] border border-[#262c3b] text-left space-y-2 group transition-all"
                      >
                        <Upload className="w-6 h-6 text-[#2fd17b] group-hover:scale-110 transition-transform" />
                        <h5 className="text-sm font-bold text-white">Tải Lên Mới</h5>
                        <p className="text-xs text-gray-400">Tải lên bài hát .MP3 hoặc tập podcast mới</p>
                      </button>
                    </div>
                  </div>
                )}

                {/* CASE 2: Role = admin */}
                {isAdminRole && (
                  <div className="space-y-4">
                    <div className="p-5 rounded-2xl bg-amber-950/20 border border-amber-500/30 space-y-2">
                      <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
                        <ShieldCheck className="w-5 h-5" />
                        <span>Tài khoản Quản trị viên (Admin)</span>
                      </div>
                      <p className="text-xs text-gray-300 leading-relaxed">
                        Bạn đang đăng nhập với quyền Admin. Bạn có quyền truy cập Admin Portal để xét duyệt hồ sơ Creator cũng như Creator Studio để quản lý nội dung.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <button
                        type="button"
                        onClick={() => navigate(ROUTES.ADMIN)}
                        className="p-4 rounded-2xl bg-[#161922] hover:bg-[#1c212e] border border-[#262c3b] text-left space-y-1.5"
                      >
                        <ShieldCheck className="w-5 h-5 text-amber-400" />
                        <h5 className="text-xs font-bold text-white">Admin Portal</h5>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(ROUTES.CREATOR_STUDIO)}
                        className="p-4 rounded-2xl bg-[#161922] hover:bg-[#1c212e] border border-[#262c3b] text-left space-y-1.5"
                      >
                        <LayoutDashboard className="w-5 h-5 text-[#2fd17b]" />
                        <h5 className="text-xs font-bold text-white">Creator Studio</h5>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(ROUTES.CREATOR_UPLOAD)}
                        className="p-4 rounded-2xl bg-[#161922] hover:bg-[#1c212e] border border-[#262c3b] text-left space-y-1.5"
                      >
                        <Upload className="w-5 h-5 text-[#2fd17b]" />
                        <h5 className="text-xs font-bold text-white">Tải Lên Mới</h5>
                      </button>
                    </div>
                  </div>
                )}

                {/* CASE 3: Listener with status = pending */}
                {isListenerRole && creatorStatus === 'pending' && (
                  <div className="p-6 rounded-2xl bg-[#282216] border border-amber-500/40 space-y-4">
                    <div className="flex items-center gap-2.5 text-amber-400 font-bold text-sm">
                      <Clock className="w-5 h-5" />
                      <span>Hồ Sơ Đang Chờ Admin Xét Duyệt (Pending)</span>
                    </div>
                    <p className="text-xs text-gray-300 leading-relaxed">
                      Hồ sơ đăng ký Creator của bạn đã được ghi nhận và đang chờ xét duyệt. Trong thời gian chờ, bạn không thể chỉnh sửa hoặc nộp thêm hồ sơ trùng lặp.
                    </p>
                    {latestApplication && (
                      <div className="p-4 bg-[#181510] rounded-xl text-xs space-y-1.5 text-gray-300 border border-amber-900/40">
                        <p>
                          Mã hồ sơ: <span className="font-mono text-white">#{latestApplication.applicationId}</span>
                        </p>
                        <p>
                          Tên kênh: <span className="text-white font-semibold">{latestApplication.submittedChannelName}</span>
                        </p>
                        <p>
                          Lĩnh vực: <span className="text-white">{latestApplication.activityField}</span>
                        </p>
                        <p>
                          Giới thiệu: <span className="text-white">{latestApplication.submittedBio || 'Không có'}</span>
                        </p>
                        <p>
                          Ngày nộp: <span className="text-white">{formatDateTime(latestApplication.submittedAt)}</span>
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* CASE 4: Listener with status = approved (awaiting role refresh) */}
                {isListenerRole && creatorStatus === 'approved' && (
                  <div className="p-6 rounded-2xl bg-[#142e22] border border-[#2fd17b]/40 space-y-3">
                    <div className="flex items-center gap-2 text-[#2fd17b] font-bold text-sm">
                      <CheckCircle2 className="w-5 h-5" />
                      <span>Hồ sơ Creator đã được phê duyệt</span>
                    </div>
                    <p className="text-xs text-gray-300">
                      Vui lòng bấm &ldquo;Làm mới trạng thái&rdquo; để đồng bộ quyền Creator mới nhất từ máy chủ.
                    </p>
                    <button
                      type="button"
                      onClick={handleManualRefresh}
                      className="px-4 py-2 rounded-xl bg-[#2fd17b] text-black font-bold text-xs"
                    >
                      Đồng bộ quyền ngay
                    </button>
                  </div>
                )}

                {/* CASE 5: Listener with status = none or rejected -> Application Form */}
                {isListenerRole && (creatorStatus === 'none' || creatorStatus === 'rejected') && (
                  <div className="space-y-5">
                    {creatorStatus === 'rejected' && (
                      <div className="p-5 rounded-2xl bg-rose-950/30 border border-rose-500/40 space-y-2.5">
                        <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
                          <AlertCircle className="w-5 h-5" />
                          <span>Hồ Sơ Gần Nhất Đã Bị Từ Chối</span>
                        </div>
                        {latestApplication && (
                          <div className="text-xs text-gray-300 space-y-1">
                            <p>
                              Ngày nộp: <span className="text-white">{formatDateTime(latestApplication.submittedAt)}</span>
                              {latestApplication.reviewedAt && (
                                <> · Ngày duyệt: <span className="text-white">{formatDateTime(latestApplication.reviewedAt)}</span></>
                              )}
                            </p>
                            <p className="text-rose-200 bg-rose-950/60 border border-rose-500/30 rounded-xl px-3 py-2">
                              Lý do từ chối: <span className="font-semibold">{latestApplication.rejectionReason || 'Không có lý do chi tiết.'}</span>
                            </p>
                          </div>
                        )}
                        <p className="text-xs text-gray-300">
                          Bạn có thể nộp hồ sơ mới bên dưới. Lịch sử các lần nộp trước vẫn được lưu giữ.
                        </p>
                      </div>
                    )}

                    <form onSubmit={handleSubmitApplication} noValidate className="space-y-4">
                      <div className="p-4 rounded-2xl bg-[#161a24] border border-[#232838] text-xs text-gray-300 space-y-1">
                        <p className="font-bold text-white">
                          {creatorStatus === 'rejected'
                            ? 'Nộp hồ sơ đăng ký Creator mới'
                            : 'Đăng ký trở thành Nhà sáng tạo (Creator)'}
                        </p>
                        <p className="text-gray-400">
                          Nộp thông tin kênh của bạn để được xét duyệt quyền xuất bản bài hát và podcast lên hệ thống.
                        </p>
                      </div>

                      {appErrors.form && (
                        <p role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-300">
                          {appErrors.form}
                        </p>
                      )}

                      <div>
                        <label htmlFor="apply-channel-name" className="block text-xs font-semibold text-gray-300 mb-1.5">
                          Nghệ danh hoặc Tên kênh sáng tạo (2–100 ký tự) *
                        </label>
                        <input
                          id="apply-channel-name"
                          type="text"
                          value={appChannelName}
                          onChange={(e) => {
                            setAppChannelName(e.target.value);
                            setAppErrors((prev) => ({ ...prev, channelName: '', form: '' }));
                          }}
                          disabled={isSubmittingApp}
                          maxLength={100}
                          placeholder="Ví dụ: Đạt Beatmaker Studio hoặc Vũ Trụ Podcast"
                          className="w-full bg-[#1b1f2b] border border-[#272d3e] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#2fd17b] disabled:opacity-60"
                        />
                        {appErrors.channelName && (
                          <p className="mt-1 text-[11px] text-rose-400">{appErrors.channelName}</p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="apply-activity-field" className="block text-xs font-semibold text-gray-300 mb-1.5">
                          Lĩnh vực hoạt động *
                        </label>
                        <select
                          id="apply-activity-field"
                          value={appActivityField}
                          onChange={(e) => {
                            setAppActivityField(e.target.value);
                            setAppErrors((prev) => ({ ...prev, activityField: '', form: '' }));
                          }}
                          disabled={isSubmittingApp}
                          className="w-full bg-[#1b1f2b] border border-[#272d3e] rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-[#2fd17b] disabled:opacity-60"
                        >
                          {ACTIVITY_FIELD_OPTIONS.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                        {appErrors.activityField && (
                          <p className="mt-1 text-[11px] text-rose-400">{appErrors.activityField}</p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="apply-bio" className="block text-xs font-semibold text-gray-300 mb-1.5">
                          Giới thiệu ngắn về định hướng kênh (Bio, tối đa 1.000 ký tự)
                        </label>
                        <textarea
                          id="apply-bio"
                          value={appBio}
                          onChange={(e) => {
                            setAppBio(e.target.value);
                            setAppErrors((prev) => ({ ...prev, bio: '', form: '' }));
                          }}
                          disabled={isSubmittingApp}
                          maxLength={1000}
                          placeholder="Chia sẻ kinh nghiệm sản xuất, các dự án trước đây hoặc mục tiêu định hướng..."
                          rows={4}
                          className="w-full bg-[#1b1f2b] border border-[#272d3e] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#2fd17b] disabled:opacity-60"
                        />
                        {appErrors.bio && (
                          <p className="mt-1 text-[11px] text-rose-400">{appErrors.bio}</p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmittingApp}
                        className="w-full py-3 rounded-xl bg-[#2fd17b] hover:bg-[#28b86c] text-black font-extrabold text-xs shadow-brand-glow transition-all inline-flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        {isSubmittingApp ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Đang gửi hồ sơ...</span>
                          </>
                        ) : (
                          <span>
                            {creatorStatus === 'rejected'
                              ? 'Nộp Hồ Sơ Creator Mới (UC12)'
                              : 'Gửi Hồ Sơ Đăng Ký Creator (UC12)'}
                          </span>
                        )}
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Application History Section (GET /api/creator-applications/me) */}
          <div className="bg-[#141720] border border-[#212634] rounded-3xl p-6 sm:p-8 shadow-md space-y-5">
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#1f2433]">
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-[#2fd17b]" />
                <h3 className="text-base font-extrabold text-white">Lịch Sử Hồ Sơ Đăng Ký Creator</h3>
              </div>
              <span className="text-xs text-gray-400">
                Tổng: <strong className="text-white">{pagination.total}</strong> hồ sơ
              </span>
            </div>

            {isLoadingData ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-gray-400">
                <Loader2 className="w-4 h-4 animate-spin text-[#2fd17b]" />
                <span>Đang tải lịch sử hồ sơ...</span>
              </div>
            ) : applications.length === 0 ? (
              <p className="py-6 text-center text-xs text-gray-400">
                Bạn chưa có hồ sơ đăng ký Creator nào.
              </p>
            ) : (
              <div className="space-y-3">
                {applications.map((item) => {
                  const itemMeta = STATUS_META[item.status] || STATUS_META.none;
                  return (
                    <div
                      key={item.applicationId}
                      className="p-4 rounded-2xl bg-[#161a24] border border-[#232838] space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-gray-400">#{item.applicationId}</span>
                          <span className="font-bold text-white">{item.submittedChannelName}</span>
                          <span className="text-gray-500">·</span>
                          <span className="text-gray-300">{item.activityField}</span>
                        </div>
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${itemMeta.badgeClass}`}>
                          {itemMeta.label} ({item.status})
                        </span>
                      </div>

                      {item.submittedBio && (
                        <p className="text-gray-300 leading-relaxed">
                          Bio lúc nộp: {item.submittedBio}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gray-400">
                        <span>Ngày nộp: {formatDateTime(item.submittedAt)}</span>
                        {item.reviewedAt && (
                          <span>Ngày xét duyệt: {formatDateTime(item.reviewedAt)}</span>
                        )}
                      </div>

                      {item.status === 'rejected' && item.rejectionReason && (
                        <div className="mt-2 p-2.5 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-200">
                          <span className="font-semibold">Lý do từ chối:</span> {item.rejectionReason}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination Controls */}
            {pagination.total > HISTORY_PAGE_LIMIT && (
              <div className="pt-2 flex items-center justify-between border-t border-[#1f2433] text-xs">
                <span className="text-gray-400">
                  Trang <strong className="text-white">{pagination.page}</strong> / {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentPage <= 1 || isLoadingData}
                    onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1b202c] hover:bg-[#232939] border border-[#272e40] text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Trước</span>
                  </button>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages || isLoadingData}
                    onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1b202c] hover:bg-[#232939] border border-[#272e40] text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <span>Sau</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
      />

      <AvatarCropModal
        isOpen={isCropModalOpen}
        file={selectedAvatarFile}
        isSubmitting={isUploadingAvatar}
        error={cropError}
        onCancel={closeCropModal}
        onConfirm={handleUploadAvatar}
      />
    </div>
  );
};
