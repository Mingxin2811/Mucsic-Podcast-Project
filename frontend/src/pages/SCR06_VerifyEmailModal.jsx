import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Mail, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { resendRegistrationOtp, verifyRegistrationEmail } from '../api/services/auth';

const RESEND_SECONDS = 60;

function waitSeconds(result) {
  const value = Number(result.retryAfter ?? result.error?.details?.retryAfterSeconds);
  return Number.isFinite(value) && value > 0 ? Math.ceil(value) : 0;
}

function errorMessage(result, action) {
  const code = result.error?.code;
  if (result.status === 0) return 'Không kết nối được máy chủ. Kiểm tra kết nối rồi thử lại.';
  if (result.status === 429 || code === 'RATE_LIMITED') {
    const seconds = waitSeconds(result);
    return seconds ? `Bạn đã gửi quá nhiều mã. Vui lòng thử lại sau ${seconds} giây.` : 'Bạn đã gửi quá nhiều mã. Vui lòng chờ trước khi thử lại.';
  }
  if (result.status === 409 && waitSeconds(result)) return `Mã đang được gửi. Vui lòng chờ ${waitSeconds(result)} giây rồi thử lại.`;
  if (result.status === 503 || code === 'SERVICE_UNAVAILABLE') return 'Dịch vụ email đang bận. Hãy thử gửi lại sau.';
  if (code === 'VALIDATION_ERROR' || result.status === 400) {
    return action === 'verify' ? 'Mã OTP sai, đã hết hạn hoặc mật khẩu không khớp. Kiểm tra email và thử lại.' : 'Mật khẩu đăng ký không khớp. Hãy quay lại đăng ký để nhập lại.';
  }
  if (result.status === 409) return 'Yêu cầu xác minh hiện chưa thể hoàn tất. Hãy thử lại sau.';
  return result.error?.message || 'Đã xảy ra lỗi. Vui lòng thử lại.';
}

export const SCR06_VerifyEmailModal = () => {
  const { activeModal, modalPayload, openModal, closeModal, showToast } = useAuth();
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(RESEND_SECONDS);
  const [verified, setVerified] = useState(false);
  const email = modalPayload?.email || '';
  const password = modalPayload?.password || '';

  useEffect(() => {
    if (activeModal !== 'verify-email' || !email) return undefined;
    setOtp(''); setError(''); setBusy(false); setVerified(false); setSeconds(RESEND_SECONDS);
    return undefined;
  }, [activeModal, email]);

  useEffect(() => {
    if (activeModal !== 'verify-email' || seconds <= 0) return undefined;
    const timer = window.setTimeout(() => setSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [activeModal, seconds]);

  if (activeModal !== 'verify-email') return null;

  const finish = () => {
    setVerified(true);
    showToast('Xác minh email thành công. Vui lòng đăng nhập để tiếp tục.', 'success');
    window.setTimeout(() => openModal('login', { email }), 900);
  };

  const handleVerify = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!/^\d{6}$/.test(otp)) { setError('Vui lòng nhập đủ mã OTP gồm 6 chữ số.'); return; }
    setBusy(true); setError('');
    const result = await verifyRegistrationEmail({ email, otp, password });
    setBusy(false);
    if (result.ok && result.status === 200 && result.data?.emailVerified === true) finish();
    else { setError(errorMessage(result, 'verify')); const wait = waitSeconds(result); if (wait) setSeconds(wait); }
  };

  const handleResend = async () => {
    if (busy || seconds > 0) return;
    setBusy(true); setError('');
    const result = await resendRegistrationOtp({ email, password });
    setBusy(false);
    if (result.ok && result.status === 202 && result.data?.emailVerified === false) {
      setOtp(''); setSeconds(RESEND_SECONDS); showToast('Đã yêu cầu gửi mã xác minh mới tới email của bạn.', 'success');
    } else { setError(errorMessage(result, 'resend')); const wait = waitSeconds(result); if (wait) setSeconds(wait); }
  };

  const fieldClass = 'h-12 w-full rounded-[10px] border border-[#dde4ec] bg-white px-4 text-center font-mono text-[20px] tracking-[0.45em] text-[#182230] outline-none transition focus:border-[#2fd17b] focus:ring-2 focus:ring-[#2fd17b]/20';

  return (
    <div className="fixed inset-0 z-[60] flex min-h-screen items-center justify-center overflow-y-auto bg-[#f3f6fa] px-4 py-8 text-[#182230]" role="dialog" aria-modal="true" aria-labelledby="verify-email-title">
      <div className="absolute left-5 top-5 flex h-10 items-center gap-2.5 sm:left-10 sm:top-8">
        <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[11px] bg-[#2fd17b] font-bold text-[#0c0e12]">S</span>
        <span className="font-[700] tracking-[0.04em]">SOUNDWAVE</span>
      </div>
      <section className="w-full max-w-[484px] rounded-[18px] border border-[#dde4ec] bg-white px-6 py-7 shadow-[0_16px_48px_rgba(24,34,48,0.08)] sm:px-[30px] sm:py-8">
        <div className="mb-5 flex items-start justify-between">
          <div><p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#168c4c]">Bước 2 · Xác minh tài khoản</p><h1 id="verify-email-title" className="font-['Plus_Jakarta_Sans'] text-[19px] font-bold">Xác minh email</h1></div>
          <button type="button" aria-label="Đóng" onClick={closeModal} className="rounded-full p-2 text-[#6a7787] hover:bg-[#f3f6fa]"><X className="h-5 w-5" /></button>
        </div>
        <div className="mb-5 flex gap-3 rounded-xl bg-[#f5f8fa] p-3.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e4f8ed] text-[#168c4c]"><Mail className="h-4 w-4" /></span>
          <p className="text-[12px] leading-5 text-[#6a7787]">Nhập mã 6 chữ số đã gửi tới <strong className="break-all text-[#182230]">{email}</strong>. Mã có hiệu lực trong 5 phút.</p>
        </div>
        {error && <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] leading-5 text-rose-700">{error}</p>}
        {verified ? <div role="status" className="py-5 text-center"><CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-[#168c4c]" /><p className="font-semibold">Email đã được xác minh</p><p className="mt-1 text-[12px] text-[#6a7787]">Đang chuyển tới màn hình đăng nhập…</p></div> : <>
          <form onSubmit={handleVerify} className="space-y-4">
            <div><label htmlFor="verify-email-otp" className="mb-1.5 block text-[11px] font-medium text-[#6a7787]">Mã xác minh</label><input id="verify-email-otp" name="otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={otp} onChange={(event) => { setOtp(event.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }} aria-invalid={!!error} className={fieldClass} placeholder="• • • • • •" /></div>
            <button type="submit" disabled={busy} className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#2fd17b] px-4 text-[14px] font-bold text-[#07130c] transition hover:bg-[#27bf6d] focus:outline-none focus:ring-2 focus:ring-[#168c4c] focus:ring-offset-2 disabled:cursor-wait disabled:opacity-70"><ShieldCheck className="h-4 w-4" />{busy ? 'Đang xác minh…' : 'Xác nhận email'}</button>
          </form>
          <div className="mt-5 text-center"><p className="text-[11px] text-[#6a7787]">Chưa nhận được email?</p><button type="button" disabled={busy || seconds > 0} onClick={handleResend} className="mt-1 inline-flex min-h-11 items-center gap-2 px-2 text-[12px] font-semibold text-[#168c4c] underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:text-[#8993a0] disabled:no-underline"><RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />{seconds > 0 ? `Gửi lại mã sau ${seconds} giây` : 'Gửi lại mã OTP'}</button></div>
        </>}
        <div className="mt-5 border-t border-[#edf0f4] pt-3 text-center"><button type="button" onClick={() => openModal('register')} className="inline-flex min-h-11 items-center gap-1 px-2 text-[11px] text-[#6a7787] hover:text-[#182230]"><ArrowLeft className="h-3 w-3" />Quay lại đăng ký</button></div>
      </section>
    </div>
  );
};
