import React, { useState } from 'react';
import { ArrowRight, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const initialForm = { username: '', email: '', password: '' };

export const SCR06_RegisterModal = () => {
  const { activeModal, openModal, register, showToast } = useAuth();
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

    if (username.length < 2 || username.length > 50) {
      nextErrors.username = 'Tên hiển thị phải từ 2 đến 50 ký tự.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = 'Vui lòng nhập email hợp lệ.';
    }
    if (formData.password.length < 12 || formData.password.length > 128) {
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
      if (result.status === 400 || code === 'VALIDATION_ERROR') {
        setErrors({ form: result.error?.message || 'Thông tin đăng ký chưa hợp lệ. Vui lòng kiểm tra lại.' });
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

  const fieldClass = 'h-[41px] w-full rounded-[9px] border border-[#dde4ec] bg-white px-3 text-[13px] text-[#182230] outline-none transition focus:border-[#2fd17b] focus:ring-2 focus:ring-[#2fd17b]/20';

  return (
    <div className="fixed inset-0 z-50 flex min-h-screen items-center justify-center overflow-y-auto bg-[#f3f6fa] px-4 py-8 text-[#182230]">
      <div className="absolute left-5 top-5 flex h-10 items-center gap-2.5 sm:left-10 sm:top-8">
        <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[11px] bg-[#2fd17b] font-bold text-[#0c0e12]">S</span>
        <span className="font-[700] tracking-[0.04em]">SOUNDWAVE</span>
      </div>

      <section aria-labelledby="register-title" className="w-full max-w-[484px] rounded-[18px] border border-[#dde4ec] bg-white px-6 py-7 shadow-[0_16px_48px_rgba(24,34,48,0.08)] sm:min-h-[500px] sm:px-[30px] sm:py-6">
        <h1 id="register-title" className="mb-5 font-['Plus_Jakarta_Sans'] text-[19px] font-bold">Tạo tài khoản</h1>

        {errors.form && <p role="alert" className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] leading-5 text-rose-700">{errors.form}</p>}

        <form onSubmit={handleSubmit} noValidate className="space-y-[11px]">
          <div>
            <label htmlFor="register-username" className="mb-1.5 block text-[11px] font-medium text-[#6a7787]">Tên hiển thị</label>
            <div className="relative">
              <UserRound aria-hidden="true" className="absolute left-3 top-[13px] h-4 w-4 text-[#8b96a5]" />
              <input id="register-username" name="username" autoComplete="name" required minLength={2} maxLength={50} value={formData.username} onChange={updateField('username')} aria-invalid={!!errors.username} aria-describedby={errors.username ? 'register-username-error' : undefined} placeholder="Tên của bạn" className={`${fieldClass} pl-10`} />
            </div>
            {errors.username && <p id="register-username-error" className="mt-1 text-[11px] text-rose-600">{errors.username}</p>}
          </div>

          <div>
            <label htmlFor="register-email" className="mb-1.5 block text-[11px] font-medium text-[#6a7787]">Email</label>
            <div className="relative">
              <Mail aria-hidden="true" className="absolute left-3 top-[13px] h-4 w-4 text-[#8b96a5]" />
              <input id="register-email" name="email" type="email" autoComplete="email" required value={formData.email} onChange={updateField('email')} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'register-email-error' : undefined} placeholder="name@example.com" className={`${fieldClass} pl-10`} />
            </div>
            {errors.email && <p id="register-email-error" className="mt-1 text-[11px] text-rose-600">{errors.email}</p>}
          </div>

          <div>
            <label htmlFor="register-password" className="mb-1.5 block text-[11px] font-medium text-[#6a7787]">Mật khẩu</label>
            <div className="relative">
              <LockKeyhole aria-hidden="true" className="absolute left-3 top-[13px] h-4 w-4 text-[#8b96a5]" />
              <input id="register-password" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={formData.password} onChange={updateField('password')} aria-invalid={!!errors.password} aria-describedby={errors.password ? 'register-password-error' : 'register-password-help'} placeholder="12–128 ký tự" className={`${fieldClass} pl-10`} />
            </div>
            {errors.password ? <p id="register-password-error" className="mt-1 text-[11px] text-rose-600">{errors.password}</p> : <p id="register-password-help" className="mt-1 text-[10px] text-[#6a7787]">Dùng từ 12 đến 128 ký tự.</p>}
          </div>

          <div className="pt-1">
            <p className="text-[12px] font-semibold">Xác minh email</p>
            <p className="mt-1 text-[10px] leading-4 text-[#6a7787]">Mã xác minh sẽ được gửi tới email. Sau khi đăng ký, bạn sẽ chuyển sang bước nhập mã.</p>
          </div>

          <button type="submit" disabled={isSubmitting} className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#2fd17b] px-4 text-[14px] font-bold text-[#07130c] transition hover:bg-[#27bf6d] focus:outline-none focus:ring-2 focus:ring-[#168c4c] focus:ring-offset-2 disabled:cursor-wait disabled:opacity-70">
            <span>{isSubmitting ? 'Đang gửi đăng ký…' : 'Tạo tài khoản'}</span>
            {!isSubmitting && <ArrowRight aria-hidden="true" className="h-4 w-4" />}
          </button>
        </form>

        <div className="mt-5 border-t border-[#edf0f4] pt-4 text-center text-[11px]">
          <span className="text-[#6a7787]">Đã có tài khoản? </span>
          <button type="button" onClick={() => { setFormData(initialForm); openModal('login'); }} className="min-h-11 px-2 font-semibold text-[#168c4c] underline-offset-2 hover:underline">Đăng nhập</button>
        </div>
      </section>
    </div>
  );
};
