import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { AuthShell } from './AuthShell';

export const ChangePasswordModal = ({ isOpen, onClose }) => {
  const { currentUser, authorizedFetch, clearAuthSession, openModal, showToast } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetState = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
    setErrors({});
    setIsSubmitting(false);
  };

  useEffect(() => {
    resetState();
    return () => resetState();
  }, [isOpen]);

  if (!isOpen || !currentUser) return null;

  const handleFieldChange = (field, setter) => (event) => {
    setter(event.target.value);
    setErrors((prev) => ({ ...prev, [field]: '', form: '' }));
  };

  const validate = () => {
    const nextErrors = {};
    if (currentPassword.length === 0) {
      nextErrors.currentPassword = 'Vui lòng nhập mật khẩu hiện tại.';
    }
    const newLen = Array.from(newPassword).length;
    if (newLen < 12 || newLen > 128) {
      nextErrors.newPassword = 'Mật khẩu mới phải có từ 12 đến 128 ký tự.';
    }
    if (confirmPassword !== newPassword) {
      nextErrors.confirmPassword = 'Mật khẩu xác nhận không khớp.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting || !validate()) return;

    const userEmail = currentUser.email;
    setIsSubmitting(true);
    setErrors({});

    try {
      const result = await authorizedFetch('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });

      if (result.status === 204 || result.ok) {
        resetState();
        clearAuthSession();
        onClose();
        showToast('Đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.', 'success');
        openModal('login', { email: userEmail, passwordChanged: true });
        return;
      }

      if (result.status === 401) {
        resetState();
        onClose();
        return;
      }

      const code = result.error?.code;
      if (result.status === 400 || code === 'VALIDATION_ERROR') {
        const fieldErrors = {};
        if (Array.isArray(result.error?.details?.fields)) {
          for (const item of result.error.details.fields) {
            if (item.field === 'body.currentPassword') fieldErrors.currentPassword = item.reason;
            if (item.field === 'body.newPassword') fieldErrors.newPassword = item.reason;
          }
        }
        setErrors({
          ...fieldErrors,
          form: result.error?.message || 'Thông tin mật khẩu chưa hợp lệ. Vui lòng kiểm tra lại.',
        });
        return;
      }

      if (result.status === 403 || code === 'FORBIDDEN') {
        setErrors({ form: 'Yêu cầu bị từ chối do Origin hoặc CSRF không hợp lệ. Vui lòng thử lại.' });
        return;
      }

      if (result.status === 503 || code === 'SERVICE_UNAVAILABLE') {
        setErrors({ form: 'Dịch vụ đổi mật khẩu tạm thời không khả dụng. Vui lòng thử lại sau.' });
        return;
      }

      setErrors({
        form: result.status === 0
          ? 'Không kết nối được máy chủ. Vui lòng kiểm tra kết nối và thử lại.'
          : result.error?.message || 'Không thể đổi mật khẩu lúc này. Vui lòng thử lại.',
      });
    } catch {
      setErrors({ form: 'Dịch vụ đang gặp sự cố. Vui lòng thử lại sau.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (isSubmitting) return;
    resetState();
    onClose();
  };

  return (
    <AuthShell
      titleId="change-password-title"
      title="Đổi mật khẩu"
      onClose={handleClose}
      maxWidthClass="max-w-[448px]"
    >
      <p className="mb-4 text-[12px] leading-5 text-[#5c6b7a]">
        Sau khi đổi mật khẩu, tất cả phiên đăng nhập hiện tại sẽ bị thu hồi và bạn cần đăng nhập lại.
      </p>

      {errors.form && (
        <p
          role="alert"
          className="mb-3.5 rounded-xl border border-rose-300/80 bg-rose-50/90 px-3.5 py-2.5 text-[12px] leading-5 text-rose-700"
        >
          {errors.form}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label
            htmlFor="change-current-password"
            className="mb-1.5 block text-[12px] font-medium text-[#5c6b7a]"
          >
            Mật khẩu hiện tại
          </label>
          <div className="relative">
            <input
              id="change-current-password"
              name="currentPassword"
              type={showCurrent ? 'text' : 'password'}
              autoComplete="current-password"
              value={currentPassword}
              onChange={handleFieldChange('currentPassword', setCurrentPassword)}
              disabled={isSubmitting}
              aria-invalid={!!errors.currentPassword}
              placeholder="Nhập mật khẩu hiện tại"
              className="w-full rounded-[12px] border border-[#dce6ef] bg-white px-3.5 py-2.5 pr-10 text-[13px] text-[#14202e] placeholder-[#94a3b8] outline-none transition focus:border-[#2fd17b] focus:ring-2 focus:ring-[#2fd17b]/20 disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowCurrent((prev) => !prev)}
              aria-label={showCurrent ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#14202e]"
            >
              {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.currentPassword && (
            <p className="mt-1 text-[11px] text-rose-600">{errors.currentPassword}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="change-new-password"
            className="mb-1.5 block text-[12px] font-medium text-[#5c6b7a]"
          >
            Mật khẩu mới (12–128 ký tự)
          </label>
          <div className="relative">
            <input
              id="change-new-password"
              name="newPassword"
              type={showNew ? 'text' : 'password'}
              autoComplete="new-password"
              value={newPassword}
              onChange={handleFieldChange('newPassword', setNewPassword)}
              disabled={isSubmitting}
              aria-invalid={!!errors.newPassword}
              placeholder="Nhập mật khẩu mới (từ 12 ký tự)"
              className="w-full rounded-[12px] border border-[#dce6ef] bg-white px-3.5 py-2.5 pr-10 text-[13px] text-[#14202e] placeholder-[#94a3b8] outline-none transition focus:border-[#2fd17b] focus:ring-2 focus:ring-[#2fd17b]/20 disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowNew((prev) => !prev)}
              aria-label={showNew ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#14202e]"
            >
              {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.newPassword && (
            <p className="mt-1 text-[11px] text-rose-600">{errors.newPassword}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="change-confirm-password"
            className="mb-1.5 block text-[12px] font-medium text-[#5c6b7a]"
          >
            Xác nhận mật khẩu mới
          </label>
          <div className="relative">
            <input
              id="change-confirm-password"
              name="confirmPassword"
              type={showConfirm ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={handleFieldChange('confirmPassword', setConfirmPassword)}
              disabled={isSubmitting}
              aria-invalid={!!errors.confirmPassword}
              placeholder="Nhập lại mật khẩu mới"
              className="w-full rounded-[12px] border border-[#dce6ef] bg-white px-3.5 py-2.5 pr-10 text-[13px] text-[#14202e] placeholder-[#94a3b8] outline-none transition focus:border-[#2fd17b] focus:ring-2 focus:ring-[#2fd17b]/20 disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              aria-label={showConfirm ? 'Ẩn xác nhận mật khẩu' : 'Hiện xác nhận mật khẩu'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#14202e]"
            >
              {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.confirmPassword && (
            <p className="mt-1 text-[11px] text-rose-600">{errors.confirmPassword}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#2fd17b] px-4 py-2.5 text-[13px] font-bold text-[#0b1b12] shadow-sm transition hover:bg-[#28b86c] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang cập nhật mật khẩu...</span>
            </>
          ) : (
            <>
              <Lock className="h-4 w-4" />
              <span>Xác nhận đổi mật khẩu</span>
            </>
          )}
        </button>
      </form>
    </AuthShell>
  );
};
