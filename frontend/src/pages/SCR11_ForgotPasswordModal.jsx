import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2, Mail, RefreshCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { requestPasswordReset, resetPasswordWithOtp } from '../api/services/auth';
import { AuthShell } from '../components/auth/AuthShell';

const RESEND_COOLDOWN_SECONDS = 60;
const DEFAULT_FORGOT_NOTICE = 'Nếu tài khoản đủ điều kiện, bạn sẽ nhận được mã khôi phục.';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(email) {
  return email.length > 0 && Array.from(email).length <= 254 && EMAIL_REGEX.test(email);
}

export const SCR11_ForgotPasswordModal = () => {
  const { activeModal, closeModal, openModal, clearAuthSession, showToast } = useAuth();
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState('');
  const [errors, setErrors] = useState({});
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetSensitiveState = () => {
    setEmail('');
    setOtp('');
    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setCooldown(0);
    setNotice('');
    setErrors({});
    setIsSendingOtp(false);
    setIsSubmitting(false);
  };

  useEffect(() => {
    if (activeModal !== 'forgot-password') {
      resetSensitiveState();
      return;
    }
    resetSensitiveState();
  }, [activeModal]);

  useEffect(() => {
    if (activeModal !== 'forgot-password' || cooldown <= 0) return undefined;
    const timer = window.setTimeout(() => setCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [activeModal, cooldown]);

  if (activeModal !== 'forgot-password') return null;

  const normalizedEmail = email.trim().toLowerCase();
  const isBusy = isSendingOtp || isSubmitting;

  const handleFieldChange = (field, setter) => (event) => {
    setter(event.target.value);
    setErrors((current) => ({ ...current, [field]: '', form: '' }));
  };

  const handleSendOtp = async () => {
    if (isBusy || cooldown > 0) return;

    if (!isValidEmail(normalizedEmail)) {
      setErrors((current) => ({
        ...current,
        email: 'Vui lòng nhập địa chỉ email hợp lệ (tối đa 254 ký tự).',
        form: '',
      }));
      return;
    }

    setIsSendingOtp(true);
    setErrors({});
    setNotice('');

    try {
      const result = await requestPasswordReset({ email: normalizedEmail });

      if (result.ok && result.status === 202) {
        setNotice(result.message || DEFAULT_FORGOT_NOTICE);
        setCooldown(RESEND_COOLDOWN_SECONDS);
        return;
      }

      const code = result.error?.code;
      if (result.status === 400 || code === 'VALIDATION_ERROR') {
        const fieldErrors = {};
        if (Array.isArray(result.error?.details?.fields)) {
          for (const item of result.error.details.fields) {
            if (item.field === 'body.email') fieldErrors.email = item.reason;
          }
        }
        setErrors({
          ...fieldErrors,
          form: result.error?.message || 'Địa chỉ email chưa hợp lệ. Vui lòng kiểm tra lại.',
        });
        return;
      }

      if (result.status === 403 || code === 'FORBIDDEN') {
        setErrors({ form: 'Yêu cầu bị từ chối. Vui lòng tải lại trang và thử lại.' });
        return;
      }

      if (result.status === 503 || code === 'SERVICE_UNAVAILABLE') {
        setErrors({ form: 'Dịch vụ khôi phục mật khẩu tạm thời không khả dụng. Vui lòng thử lại sau.' });
        return;
      }

      setErrors({
        form: result.status === 0
          ? 'Không kết nối được máy chủ. Vui lòng kiểm tra kết nối và thử lại.'
          : result.error?.message || 'Không thể gửi yêu cầu lúc này. Vui lòng thử lại.',
      });
    } catch {
      setErrors({ form: 'Dịch vụ đang gặp sự cố. Vui lòng thử lại sau.' });
    } finally {
      setIsSendingOtp(false);
    }
  };

  const validateResetForm = () => {
    const nextErrors = {};
    const passwordLen = Array.from(newPassword).length;

    if (!isValidEmail(normalizedEmail)) {
      nextErrors.email = 'Vui lòng nhập địa chỉ email hợp lệ (tối đa 254 ký tự).';
    }
    if (!/^\d{6}$/.test(otp)) {
      nextErrors.otp = 'Mã OTP phải gồm đúng 6 chữ số.';
    }
    if (passwordLen < 12 || passwordLen > 128) {
      nextErrors.newPassword = 'Mật khẩu mới phải từ 12 đến 128 ký tự.';
    }
    if (confirmPassword !== newPassword) {
      nextErrors.confirmPassword = 'Mật khẩu xác nhận không trùng khớp.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    if (isBusy || !validateResetForm()) return;

    setIsSubmitting(true);
    setErrors({});

    try {
      const result = await resetPasswordWithOtp({
        email: normalizedEmail,
        otp,
        newPassword,
      });

      if (result.ok && result.status === 204) {
        const targetEmail = normalizedEmail;
        resetSensitiveState();
        clearAuthSession();
        showToast('Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.', 'success');
        openModal('login', { email: targetEmail, passwordReset: true });
        return;
      }

      const code = result.error?.code;
      if (result.status === 400 || code === 'VALIDATION_ERROR') {
        const fieldErrors = {};
        if (Array.isArray(result.error?.details?.fields)) {
          for (const item of result.error.details.fields) {
            if (item.field === 'body.email') fieldErrors.email = item.reason;
            if (item.field === 'body.otp') fieldErrors.otp = item.reason;
            if (item.field === 'body.newPassword') fieldErrors.newPassword = item.reason;
          }
        }
        setErrors({
          ...fieldErrors,
          form:
            result.error?.message ||
            'Mã OTP không đúng, đã hết hạn, quá số lần thử hoặc đang chờ xử lý. Nếu bạn vừa yêu cầu mã, hãy chờ ít nhất 15 giây rồi thử lại.',
        });
        return;
      }

      if (result.status === 403 || code === 'FORBIDDEN') {
        setErrors({ form: 'Yêu cầu bị từ chối. Vui lòng tải lại trang và thử lại.' });
        return;
      }

      if (result.status === 503 || code === 'SERVICE_UNAVAILABLE') {
        setErrors({ form: 'Dịch vụ đặt lại mật khẩu tạm thời không khả dụng. Vui lòng thử lại sau.' });
        return;
      }

      setErrors({
        form: result.status === 0
          ? 'Không kết nối được máy chủ. Vui lòng kiểm tra kết nối và thử lại.'
          : result.error?.message || 'Không thể đặt lại mật khẩu. Vui lòng thử lại.',
      });
    } catch {
      setErrors({ form: 'Dịch vụ đang gặp sự cố. Vui lòng thử lại sau.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (isBusy) return;
    resetSensitiveState();
    closeModal();
  };

  const handleBackToLogin = () => {
    if (isBusy) return;
    resetSensitiveState();
    openModal('login');
  };

  return (
    <AuthShell
      titleId="forgot-password-title"
      title="Đặt lại mật khẩu"
      onClose={handleClose}
      maxWidthClass="max-w-[464px]"
    >
      {notice && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#b9e2cf]/80 bg-[#e6f5ee]/85 px-3.5 py-2.5 text-[12px] leading-5 text-[#0f5132]"
        >
          <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#148a4a]" />
          <span>{notice}</span>
        </div>
      )}

      {errors.form && (
        <p
          role="alert"
          className="mb-4 rounded-xl border border-rose-300/80 bg-rose-50/90 px-3.5 py-2.5 text-[12px] leading-5 text-rose-700"
        >
          {errors.form}
        </p>
      )}

      <form onSubmit={handleResetPassword} noValidate className="space-y-3.5">
        <div>
          <label
            htmlFor="reset-email"
            className="mb-1.5 block text-[12px] font-medium text-[#5c6b7a]"
          >
            Email tài khoản
          </label>
          <input
            id="reset-email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            onChange={handleFieldChange('email', setEmail)}
            disabled={isBusy}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'reset-email-error' : undefined}
            placeholder="tam.nguyen@example.com"
            required
            className="auth-input h-[42px] w-full rounded-[10px] px-3.5 text-[13px] disabled:opacity-60"
          />
          {errors.email && (
            <p id="reset-email-error" className="mt-1 text-[11px] text-rose-600">
              {errors.email}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 py-0.5">
          <span className="text-[12px] text-[#5c6b7a]">
            {cooldown > 0
              ? `Có thể yêu cầu mã mới sau ${cooldown} giây.`
              : 'Yêu cầu mã khôi phục gồm 6 chữ số.'}
          </span>
          <button
            type="button"
            onClick={handleSendOtp}
            disabled={isBusy || cooldown > 0}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#aee6c8] bg-[#dff7ea]/90 px-4 py-1.5 text-[12px] font-semibold text-[#138748] transition hover:bg-[#ccf2dc] disabled:cursor-not-allowed disabled:border-[#d3e0dd] disabled:bg-[#ebf2f0] disabled:text-[#7c8d99]"
          >
            {isSendingOtp ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Đang gửi...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{cooldown > 0 ? `Gửi lại (${cooldown}s)` : notice ? 'Gửi lại mã' : 'Gửi mã'}</span>
              </>
            )}
          </button>
        </div>

        <div>
          <label
            htmlFor="reset-otp"
            className="mb-1.5 block text-[12px] font-medium text-[#5c6b7a]"
          >
            Mã OTP 6 chữ số
          </label>
          <input
            id="reset-otp"
            name="otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={otp}
            onChange={(event) => {
              setOtp(event.target.value.replace(/\D/g, '').slice(0, 6));
              setErrors((current) => ({ ...current, otp: '', form: '' }));
            }}
            disabled={isBusy}
            aria-invalid={!!errors.otp}
            aria-describedby={errors.otp ? 'reset-otp-error' : undefined}
            placeholder="• • • • • •"
            required
            className="auth-input h-[42px] w-full rounded-[10px] px-3.5 font-mono text-[15px] tracking-[0.35em] disabled:opacity-60"
          />
          {errors.otp && (
            <p id="reset-otp-error" className="mt-1 text-[11px] text-rose-600">
              {errors.otp}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="reset-new-password"
            className="mb-1.5 block text-[12px] font-medium text-[#5c6b7a]"
          >
            Mật khẩu mới
          </label>
          <div className="relative">
            <input
              id="reset-new-password"
              name="newPassword"
              type={showNewPassword ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              value={newPassword}
              onChange={handleFieldChange('newPassword', setNewPassword)}
              disabled={isBusy}
              aria-invalid={!!errors.newPassword}
              aria-describedby={errors.newPassword ? 'reset-new-password-error' : 'reset-new-password-help'}
              placeholder="12–128 ký tự"
              required
              className="auth-input h-[42px] w-full rounded-[10px] pl-3.5 pr-10 text-[13px] disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowNewPassword((prev) => !prev)}
              disabled={isBusy}
              aria-label={showNewPassword ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#64748b] transition-colors hover:text-[#0f1c26] disabled:opacity-50"
            >
              {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.newPassword ? (
            <p id="reset-new-password-error" className="mt-1 text-[11px] text-rose-600">
              {errors.newPassword}
            </p>
          ) : (
            <p id="reset-new-password-help" className="mt-1 text-[11px] text-[#64748b]">
              Dùng từ 12 đến 128 ký tự, giữ nguyên khoảng trắng nếu có.
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="reset-confirm-password"
            className="mb-1.5 block text-[12px] font-medium text-[#5c6b7a]"
          >
            Xác nhận mật khẩu mới
          </label>
          <div className="relative">
            <input
              id="reset-confirm-password"
              name="confirmPassword"
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              value={confirmPassword}
              onChange={handleFieldChange('confirmPassword', setConfirmPassword)}
              disabled={isBusy}
              aria-invalid={!!errors.confirmPassword}
              aria-describedby={errors.confirmPassword ? 'reset-confirm-password-error' : undefined}
              placeholder="Nhập lại mật khẩu mới"
              required
              className="auth-input h-[42px] w-full rounded-[10px] pl-3.5 pr-10 text-[13px] disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              disabled={isBusy}
              aria-label={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#64748b] transition-colors hover:text-[#0f1c26] disabled:opacity-50"
            >
              {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.confirmPassword && (
            <p id="reset-confirm-password-error" className="mt-1 text-[11px] text-rose-600">
              {errors.confirmPassword}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isBusy}
          className="auth-primary-btn mt-1 flex h-[46px] w-full items-center justify-center gap-2 rounded-[12px] px-4 text-[14px] font-bold disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang đặt lại mật khẩu...</span>
            </>
          ) : (
            <span>Lưu mật khẩu mới</span>
          )}
        </button>
      </form>

      <div className="mt-4 pt-1 text-center text-[12px]">
        <button
          type="button"
          disabled={isBusy}
          onClick={handleBackToLogin}
          className="font-semibold text-[#148a4a] underline-offset-2 transition-colors hover:text-[#0f6d3a] hover:underline disabled:opacity-50"
        >
          Quay lại đăng nhập
        </button>
      </div>
    </AuthShell>
  );
};
