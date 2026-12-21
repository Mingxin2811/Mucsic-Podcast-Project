import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AuthShell } from '../components/auth/AuthShell';

const initialForm = { username: '', email: '', password: '' };

export const SCR06_RegisterModal = () => {
  const { activeModal, openModal, closeModal, register, showToast } = useAuth();
  const [formData, setFormData] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (activeModal !== 'register') return null;

  const updateField = (field) => (event) => {
    setFormData((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: '', form: '' }));
  };

  const validate = () => {
    const nextErrors = {};
    const username = formData.username.trim();
    const email = formData.email.trim();

    const usernameLen = Array.from(username).length;
    const passwordLen = Array.from(formData.password).length;

    if (usernameLen < 2 || usernameLen > 50) {
      nextErrors.username = 'Tên hiển thị phải từ 2 đến 50 ký tự.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = 'Vui lòng nhập email hợp lệ.';
    }
    if (passwordLen < 12 || passwordLen > 128) {
      nextErrors.password = 'Mật khẩu phải từ 12 đến 128 ký tự.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handoffToVerification = (email, password, reason, notice, nextAction) => {
    if (notice) showToast(notice, 'info');
    setFormData(initialForm);
    openModal('verify-email', { email, password, source: 'registration', reason, ...(nextAction ? { nextAction } : {}) });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting || !validate()) return;

    setIsSubmitting(true);
    setErrors({});
    const email = formData.email.trim().toLowerCase();
    try {
      const result = await register({ ...formData, username: formData.username.trim(), email });

      if (result.ok && [201, 202].includes(result.status) && result.data?.emailVerified === false) {
        handoffToVerification(email, formData.password, result.status === 202 ? 'registration-retry' : 'registration');
        return;
      }

      const code = result.error?.code;
      const nextAction = result.error?.details?.nextAction;
      if (result.status === 409 && nextAction === 'resendVerification') {
        handoffToVerification(email, formData.password, 'resend-verification', 'Tài khoản đang chờ xác minh. Tiếp tục tại bước xác minh email.', nextAction);
        return;
      }
      if (result.status === 409) {
        setErrors({ email: 'Email này đã có tài khoản. Hãy đăng nhập hoặc dùng email khác.' });
        return;
      }
      if (result.status === 429 || code === 'RATE_LIMITED') {
        const seconds = Number(result.retryAfter);
        setErrors({ form: Number.isFinite(seconds) && seconds > 0
          ? `Bạn đã gửi mã quá số lần cho phép. Vui lòng thử lại sau ${seconds} giây.`
          : 'Bạn đã gửi mã quá số lần cho phép. Vui lòng chờ trước khi thử lại.' });
        return;
      }
      if (result.status === 503 || code === 'SERVICE_UNAVAILABLE') {
        handoffToVerification(email, formData.password, 'delivery-unavailable', 'Dịch vụ email đang bận; tài khoản vẫn chờ xác minh. Tiếp tục để thử lại khi dịch vụ sẵn sàng.');
        return;
      }
      if (result.status === 403 || code === 'FORBIDDEN') {
        setErrors({ form: 'Yêu cầu bị từ chối. Vui lòng tải lại trang và thử lại.' });
        return;
      }
      if (result.status === 400 || code === 'VALIDATION_ERROR') {
        const fieldErrors = {};
        if (Array.isArray(result.error?.details?.fields)) {
          for (const item of result.error.details.fields) {
            if (item.field === 'body.username') fieldErrors.username = item.reason;
            if (item.field === 'body.email') fieldErrors.email = item.reason;
            if (item.field === 'body.password') fieldErrors.password = item.reason;
          }
        }
        setErrors({
          ...fieldErrors,
          form: result.error?.message || 'Thông tin đăng ký chưa hợp lệ. Vui lòng kiểm tra lại.',
        });
        return;
      }
      setErrors({ form: result.status === 0
        ? 'Không kết nối được dịch vụ đăng ký. Vui lòng kiểm tra kết nối và thử lại.'
        : result.error?.message || 'Dịch vụ đang gặp sự cố. Vui lòng thử lại sau.' });
    } catch {
      setErrors({ form: 'Dịch vụ đang gặp sự cố. Vui lòng thử lại sau.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setFormData(initialForm);
    setErrors({});
    closeModal();
  };

  return (
    <AuthShell
      titleId="register-title"
      title="Tạo tài khoản"
      onClose={handleClose}
      maxWidthClass="max-w-[464px]"
    >
      {errors.form && (
        <p role="alert" className="mb-3.5 rounded-xl border border-rose-300/80 bg-rose-50/90 px-3.5 py-2.5 text-[12px] leading-5 text-rose-700">
          {errors.form}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
        <div>
          <label htmlFor="register-username" className="mb-1.5 block text-[12px] font-medium text-[#5c6b7a]">
            Tên hiển thị
          </label>
          <input
            id="register-username"
            name="username"
            autoComplete="name"
            required
            minLength={2}
            maxLength={50}
            value={formData.username}
            onChange={updateField('username')}
            aria-invalid={!!errors.username}
            aria-describedby={errors.username ? 'register-username-error' : undefined}
            placeholder="Nguyễn Minh Tâm"
            className="auth-input h-[42px] w-full rounded-[10px] px-3.5 text-[13px]"
          />
          {errors.username && <p id="register-username-error" className="mt-1 text-[11px] text-rose-600">{errors.username}</p>}
        </div>

        <div>
          <label htmlFor="register-email" className="mb-1.5 block text-[12px] font-medium text-[#5c6b7a]">
            Email
          </label>
          <input
            id="register-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={formData.email}
            onChange={updateField('email')}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'register-email-error' : undefined}
            placeholder="tam.nguyen@example.com"
            className="auth-input h-[42px] w-full rounded-[10px] px-3.5 text-[13px]"
          />
          {errors.email && <p id="register-email-error" className="mt-1 text-[11px] text-rose-600">{errors.email}</p>}
        </div>

        <div>
          <label htmlFor="register-password" className="mb-1.5 block text-[12px] font-medium text-[#5c6b7a]">
            Mật khẩu
          </label>
          <input
            id="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={128}
            value={formData.password}
            onChange={updateField('password')}
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'register-password-error' : 'register-password-help'}
            placeholder="12–128 ký tự"
            className="auth-input h-[42px] w-full rounded-[10px] px-3.5 text-[13px]"
          />
          {errors.password
            ? <p id="register-password-error" className="mt-1 text-[11px] text-rose-600">{errors.password}</p>
            : <p id="register-password-help" className="mt-1 text-[11px] text-[#64748b]">Dùng từ 12 đến 128 ký tự.</p>}
        </div>

        <div className="pt-1">
          <p className="text-[12px] font-semibold text-[#0f1c26]">Xác minh email</p>
          <p className="mt-1 text-[11px] leading-4 text-[#5c6b7a]">
            Mã xác minh sẽ được gửi tới email. Sau khi đăng ký, bạn sẽ chuyển sang bước nhập mã 6 chữ số.
          </p>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="auth-primary-btn flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[12px] px-4 text-[14px] font-bold focus:outline-none focus:ring-2 focus:ring-[#168c4c] focus:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
        >
          <span>{isSubmitting ? 'Đang gửi đăng ký…' : 'Tạo tài khoản'}</span>
          {!isSubmitting && <ArrowRight aria-hidden="true" className="h-4 w-4" />}
        </button>
      </form>

      <div className="mt-5 border-t border-[#d8e6e3]/80 pt-4 text-center text-[12px]">
        <span className="text-[#5c6b7a]">Đã có tài khoản? </span>
        <button
          type="button"
          onClick={() => { setFormData(initialForm); openModal('login'); }}
          className="font-semibold text-[#148a4a] underline-offset-2 transition-colors hover:text-[#0f6d3a] hover:underline"
        >
          Đăng nhập
        </button>
      </div>
    </AuthShell>
  );
};
