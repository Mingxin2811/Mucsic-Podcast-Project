import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { AuthShell } from '../components/auth/AuthShell';

const RESEND_COOLDOWN_SECONDS = 60;

export const SCR11_ForgotPasswordModal = () => {
  const { activeModal, closeModal, openModal, generateConsoleOtp, resetPassword, showToast } = useAuth();
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [otpEmail, setOtpEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (activeModal !== 'forgot-password') return;
    setEmail('');
    setOtp('');
    setGeneratedOtp('');
    setOtpEmail('');
    setNewPassword('');
    setConfirmPassword('');
    setCooldown(0);
    setError('');
  }, [activeModal]);

  useEffect(() => {
    if (activeModal !== 'forgot-password' || cooldown <= 0) return undefined;
    const timer = window.setTimeout(() => setCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [activeModal, cooldown]);

  if (activeModal !== 'forgot-password') return null;

  const normalizedEmail = email.trim().toLowerCase();

  const handleSendOtp = () => {
    if (cooldown > 0) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Vui lòng nhập địa chỉ email hợp lệ trước khi gửi mã.');
      return;
    }

    setError('');
    const code = generateConsoleOtp(normalizedEmail, 'Khôi phục mật khẩu');
    setGeneratedOtp(code);
    setOtpEmail(normalizedEmail);
    setCooldown(RESEND_COOLDOWN_SECONDS);
    showToast(`Mã OTP khôi phục đã được tạo (Console: ${code})`, 'info');
  };

  const handleResetPassword = (event) => {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    if (!generatedOtp || otpEmail !== normalizedEmail) {
      setError('Vui lòng nhấn "Gửi mã" để nhận mã OTP xác thực cho email này.');
      return;
    }
    if (!/^\d{6}$/.test(otp) || otp !== generatedOtp) {
      setError('Mã OTP 6 chữ số không chính xác.');
      return;
    }
    if (newPassword.length < 12 || newPassword.length > 128) {
      setError('Mật khẩu mới phải từ 12 đến 128 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không trùng khớp.');
      return;
    }

    setError('');
    const success = resetPassword(normalizedEmail, newPassword);
    if (success) {
      openModal('login', { email: normalizedEmail, passwordReset: true });
    }
  };

  return (
    <AuthShell
      titleId="forgot-password-title"
      title="Đặt lại mật khẩu"
      onClose={closeModal}
      maxWidthClass="max-w-[464px]"
    >
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-xl border border-rose-300/80 bg-rose-50/90 px-3.5 py-2.5 text-[12px] leading-5 text-rose-700"
        >
          {error}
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
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError('');
            }}
            placeholder="tam.nguyen@example.com"
            required
            className="auth-input h-[42px] w-full rounded-[10px] px-3.5 text-[13px]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 py-0.5">
          <span className="text-[12px] text-[#5c6b7a]">
            {generatedOtp && otpEmail === normalizedEmail
              ? 'Mã đã gửi tới email đã xác minh.'
              : 'Mã gửi tới email đã xác minh.'}
          </span>
          <button
            type="button"
            onClick={handleSendOtp}
            disabled={cooldown > 0}
            className="rounded-full border border-[#aee6c8] bg-[#dff7ea]/90 px-4 py-1.5 text-[12px] font-semibold text-[#138748] transition hover:bg-[#ccf2dc] disabled:cursor-not-allowed disabled:border-[#d3e0dd] disabled:bg-[#ebf2f0] disabled:text-[#7c8d99]"
          >
            {cooldown > 0 ? `Gửi lại (${cooldown}s)` : 'Gửi mã'}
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
              setError('');
            }}
            placeholder="• • • • • •"
            required
            className="auth-input h-[42px] w-full rounded-[10px] px-3.5 font-mono text-[15px] tracking-[0.35em]"
          />
        </div>

        <div>
          <label
            htmlFor="reset-new-password"
            className="mb-1.5 block text-[12px] font-medium text-[#5c6b7a]"
          >
            Mật khẩu mới
          </label>
          <input
            id="reset-new-password"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            value={newPassword}
            onChange={(event) => {
              setNewPassword(event.target.value);
              setError('');
            }}
            placeholder="12–128 ký tự"
            required
            className="auth-input h-[42px] w-full rounded-[10px] px-3.5 text-[13px]"
          />
        </div>

        <div>
          <label
            htmlFor="reset-confirm-password"
            className="mb-1.5 block text-[12px] font-medium text-[#5c6b7a]"
          >
            Xác nhận mật khẩu mới
          </label>
          <input
            id="reset-confirm-password"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              setError('');
            }}
            placeholder="Nhập lại mật khẩu"
            required
            className="auth-input h-[42px] w-full rounded-[10px] px-3.5 text-[13px]"
          />
        </div>

        <button
          type="submit"
          className="auth-primary-btn mt-1 flex h-[46px] w-full items-center justify-center rounded-[12px] px-4 text-[14px] font-bold"
        >
          Lưu mật khẩu mới
        </button>
      </form>

      <div className="mt-4 pt-1 text-center text-[12px]">
        <button
          type="button"
          onClick={() => openModal('login')}
          className="font-semibold text-[#148a4a] underline-offset-2 transition-colors hover:text-[#0f6d3a] hover:underline"
        >
          Quay lại đăng nhập
        </button>
      </div>
    </AuthShell>
  );
};
