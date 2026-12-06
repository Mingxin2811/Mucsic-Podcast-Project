import React, { useState, useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AuthShell } from '../components/auth/AuthShell';

export const SCR07_LoginModal = () => {
  const { activeModal, modalPayload, closeModal, openModal, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberSession, setRememberSession] = useState(false);

  useEffect(() => {
    if (activeModal !== 'login') return;
    setEmail(modalPayload?.email || '');
    setPassword('');
    setRememberSession(false);
  }, [activeModal, modalPayload]);

  if (activeModal !== 'login') return null;

  const handleSubmit = (event) => {
    event.preventDefault();
    login(email.trim(), password);
  };

  return (
    <AuthShell
      titleId="login-title"
      title="Đăng nhập"
      onClose={closeModal}
      maxWidthClass="max-w-[448px]"
    >
      {modalPayload?.email && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#2fd17b]/35 bg-[#e3f8ec]/85 px-3.5 py-2.5 text-[12px] text-[#0f5132]">
          <Sparkles className="h-4 w-4 shrink-0 text-[#148a4a]" />
          <span>
            {modalPayload?.passwordReset
              ? 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới.'
              : 'Xác minh email thành công! Vui lòng nhập mật khẩu để đăng nhập.'}
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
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
            onChange={(event) => setEmail(event.target.value)}
            placeholder="tam.nguyen@example.com"
            required
            className="auth-input h-[42px] w-full rounded-[10px] px-3.5 text-[13px]"
          />
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="mb-1.5 block text-[12px] font-medium text-[#5c6b7a]"
          >
            Mật khẩu
          </label>
          <input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="•••••••••••••"
            required
            className="auth-input h-[42px] w-full rounded-[10px] px-3.5 text-[13px]"
          />
        </div>

        <div className="flex items-center justify-between gap-3 pt-0.5 text-[12px]">
          <label className="flex cursor-pointer items-center gap-2 text-[#5c6b7a] select-none">
            <input
              type="checkbox"
              checked={rememberSession}
              onChange={(event) => setRememberSession(event.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#bfd0cd] accent-[#2fd17b]"
            />
            <span>Ghi nhớ phiên đăng nhập 24 giờ</span>
          </label>

          <button
            type="button"
            onClick={() => openModal('forgot-password')}
            className="shrink-0 font-medium text-[#148a4a] underline-offset-2 transition-colors hover:text-[#0f6d3a] hover:underline"
          >
            Quên mật khẩu?
          </button>
        </div>

        <button
          type="submit"
          className="auth-primary-btn mt-1 flex h-[46px] w-full items-center justify-center rounded-[12px] px-4 text-[14px] font-bold"
        >
          Đăng nhập
        </button>
      </form>

      <div className="mt-5 border-t border-[#d8e6e3]/80 pt-4 text-center text-[12px]">
        <span className="text-[#5c6b7a]">Chưa có tài khoản? </span>
        <button
          type="button"
          onClick={() => openModal('register')}
          className="font-semibold text-[#148a4a] underline-offset-2 transition-colors hover:text-[#0f6d3a] hover:underline"
        >
          Đăng ký
        </button>
      </div>
    </AuthShell>
  );
};
