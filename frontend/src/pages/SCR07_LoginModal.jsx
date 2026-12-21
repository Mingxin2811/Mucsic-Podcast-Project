import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AuthShell } from '../components/auth/AuthShell';

export const SCR07_LoginModal = () => {
  const { activeModal, modalPayload, closeModal, openModal, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (activeModal !== 'login') return;
    setEmail(modalPayload?.email || '');
    setPassword('');
    setShowPassword(false);
    setErrors({});
    setIsSubmitting(false);
  }, [activeModal, modalPayload]);

  if (activeModal !== 'login') return null;

  const updateField = (field, setter) => (event) => {
    setter(event.target.value);
    setErrors((current) => ({ ...current, [field]: '', form: '' }));
  };

  const validate = () => {
    const nextErrors = {};
    const trimmedEmail = email.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = 'Vui lòng nhập email hợp lệ.';
    }
    if (password.length === 0) {
      nextErrors.password = 'Vui lòng nhập mật khẩu.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting || !validate()) return;

    setIsSubmitting(true);
    setErrors({});

    try {
      const result = await login({ email: email.trim().toLowerCase(), password });
      if (result.ok) return;

      const code = result.error?.code;
      if (result.status === 401 || code === 'UNAUTHENTICATED') {
        setErrors({
          form: result.error?.message || 'Email hoặc mật khẩu không đúng, hoặc tài khoản chưa sẵn sàng.',
        });
        return;
      }

      if (result.status === 400 || code === 'VALIDATION_ERROR') {
        const fieldErrors = {};
        if (Array.isArray(result.error?.details?.fields)) {
          for (const item of result.error.details.fields) {
            if (item.field === 'body.email') fieldErrors.email = item.reason;
            if (item.field === 'body.password') fieldErrors.password = item.reason;
          }
        }
        setErrors({
          ...fieldErrors,
          form: result.error?.message || 'Thông tin đăng nhập chưa hợp lệ. Vui lòng kiểm tra lại.',
        });
        return;
      }

      if (result.status === 403 || code === 'FORBIDDEN') {
        setErrors({ form: 'Yêu cầu bị từ chối. Vui lòng tải lại trang và thử lại.' });
        return;
      }

      if (result.status === 503 || code === 'SERVICE_UNAVAILABLE') {
        setErrors({ form: 'Dịch vụ xác thực tạm thời không khả dụng. Vui lòng thử lại sau.' });
        return;
      }

      setErrors({
        form: result.status === 0
          ? 'Không kết nối được dịch vụ đăng nhập. Vui lòng kiểm tra kết nối và thử lại.'
          : result.error?.message || 'Đăng nhập thất bại. Vui lòng thử lại.',
      });
    } catch {
      setErrors({ form: 'Dịch vụ đang gặp sự cố. Vui lòng thử lại sau.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (isSubmitting) return;
    setEmail('');
    setPassword('');
    setErrors({});
    closeModal();
  };

  return (
    <AuthShell
      titleId="login-title"
      title="Đăng nhập"
      onClose={handleClose}
      maxWidthClass="max-w-[448px]"
    >
      {modalPayload?.email && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#2fd17b]/35 bg-[#e3f8ec]/85 px-3.5 py-2.5 text-[12px] text-[#0f5132]">
          <Sparkles className="h-4 w-4 shrink-0 text-[#148a4a]" />
          <span>
            {modalPayload?.passwordReset
              ? 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới.'
              : modalPayload?.passwordChanged
                ? 'Đổi mật khẩu thành công! Vui lòng đăng nhập lại bằng mật khẩu mới.'
                : 'Xác minh email thành công! Vui lòng nhập mật khẩu để đăng nhập.'}
          </span>
        </div>
      )}

      {errors.form && (
        <p role="alert" className="mb-3.5 rounded-xl border border-rose-300/80 bg-rose-50/90 px-3.5 py-2.5 text-[12px] leading-5 text-rose-700">
          {errors.form}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block text-[12px] font-medium text-[#5c6b7a]"
          >
            Email
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={updateField('email', setEmail)}
            disabled={isSubmitting}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'login-email-error' : undefined}
            placeholder="tam.nguyen@example.com"
            required
            className="auth-input h-[42px] w-full rounded-[10px] px-3.5 text-[13px] disabled:opacity-60"
          />
          {errors.email && (
            <p id="login-email-error" className="mt-1 text-[11px] text-rose-600">
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="mb-1.5 block text-[12px] font-medium text-[#5c6b7a]"
          >
            Mật khẩu
          </label>
          <div className="relative">
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={updateField('password', setPassword)}
              disabled={isSubmitting}
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              placeholder="•••••••••••••"
              required
              className="auth-input h-[42px] w-full rounded-[10px] pl-3.5 pr-10 text-[13px] disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              disabled={isSubmitting}
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#64748b] transition-colors hover:text-[#0f1c26] disabled:opacity-50"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && (
            <p id="login-password-error" className="mt-1 text-[11px] text-rose-600">
              {errors.password}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 pt-0.5 text-[12px]">
          <span className="text-[#64748b]">Phiên đăng nhập có hiệu lực 24 giờ</span>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => openModal('forgot-password')}
            className="shrink-0 font-medium text-[#148a4a] underline-offset-2 transition-colors hover:text-[#0f6d3a] hover:underline disabled:opacity-50"
          >
            Quên mật khẩu?
          </button>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="auth-primary-btn mt-1 flex h-[46px] w-full items-center justify-center gap-2 rounded-[12px] px-4 text-[14px] font-bold disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang đăng nhập...</span>
            </>
          ) : (
            <span>Đăng nhập</span>
          )}
        </button>
      </form>

      <div className="mt-5 border-t border-[#d8e6e3]/80 pt-4 text-center text-[12px]">
        <span className="text-[#5c6b7a]">Chưa có tài khoản? </span>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => openModal('register')}
          className="font-semibold text-[#148a4a] underline-offset-2 transition-colors hover:text-[#0f6d3a] hover:underline disabled:opacity-50"
        >
          Đăng ký
        </button>
      </div>
    </AuthShell>
  );
};
