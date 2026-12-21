import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { resendRegistrationOtp, verifyRegistrationEmail } from '../api/services/auth';
import { AuthShell } from '../components/auth/AuthShell';

const RESEND_SECONDS = 60;
const OTP_LENGTH = 6;

function waitSeconds(result) {
  const value = Number(result.retryAfter ?? result.error?.details?.retryAfterSeconds);
  return Number.isFinite(value) && value > 0 ? Math.ceil(value) : 0;
}

function formatDuration(totalSeconds) {
  const secs = Math.max(0, Math.ceil(totalSeconds));
  if (secs < 60) return `${secs} giây`;
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return rem > 0 ? `${mins} phút ${rem} giây` : `${mins} phút`;
}

function errorMessage(result, action, liveWaitSeconds = 0) {
  const code = result.error?.code;
  if (result.status === 0) return 'Không kết nối được máy chủ. Kiểm tra kết nối rồi thử lại.';
  if (result.status === 403 || code === 'FORBIDDEN') {
    return 'Yêu cầu bị từ chối. Vui lòng tải lại trang và thử lại.';
  }
  if (result.status === 429 || code === 'RATE_LIMITED') {
    const seconds = liveWaitSeconds || waitSeconds(result);
    return seconds
      ? `Bạn đã gửi quá nhiều mã hoặc chưa đủ thời gian chờ. Vui lòng thử lại sau ${formatDuration(seconds)}.`
      : 'Bạn đã gửi quá nhiều mã. Vui lòng chờ trước khi thử lại.';
  }
  if (result.status === 409) {
    const seconds = liveWaitSeconds || waitSeconds(result);
    if (seconds) {
      return `Mã đang được gửi. Vui lòng chờ ${formatDuration(seconds)} rồi thử xác nhận lại.`;
    }
    return 'Yêu cầu xác minh hiện chưa thể hoàn tất. Hãy thử lại sau.';
  }
  if (result.status === 503 || code === 'SERVICE_UNAVAILABLE') {
    return 'Dịch vụ email đang bận hoặc gặp lỗi. Tài khoản vẫn chờ xác minh, hãy thử gửi lại sau.';
  }
  if (code === 'VALIDATION_ERROR' || result.status === 400) {
    return action === 'verify'
      ? 'Mã OTP sai, đã hết hạn, quá số lần thử hoặc mật khẩu không khớp. Kiểm tra email và thử lại.'
      : 'Thông tin đăng ký không khớp hoặc không hợp lệ. Hãy quay lại đăng ký để nhập lại.';
  }
  return result.error?.message || 'Đã xảy ra lỗi. Vui lòng thử lại.';
}

export const SCR06_VerifyEmailModal = () => {
  const { activeModal, modalPayload, openModal, closeModal, showToast } = useAuth();
  const [digits, setDigits] = useState(Array(OTP_LENGTH).fill(''));
  const [errorState, setErrorState] = useState(null); // { result, action } | { text }
  const [busy, setBusy] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(RESEND_SECONDS);
  const [verifyWaitSeconds, setVerifyWaitSeconds] = useState(0);
  const [verified, setVerified] = useState(false);
  const inputRefs = useRef([]);
  const redirectTimerRef = useRef(null);

  const email = modalPayload?.email || '';
  const password = modalPayload?.password || '';
  const reason = modalPayload?.reason || 'registration';
  const hasCredentials = Boolean(email && password);
  const otp = digits.join('');

  useEffect(() => {
    if (activeModal !== 'verify-email') {
      if (redirectTimerRef.current) {
        window.clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
      return undefined;
    }

    setDigits(Array(OTP_LENGTH).fill(''));
    setErrorState(null);
    setBusy(false);
    setVerified(false);
    setVerifyWaitSeconds(0);
    setResendSeconds(reason === 'resend-verification' ? 0 : RESEND_SECONDS);
    return () => {
      if (redirectTimerRef.current) {
        window.clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
    };
  }, [activeModal, email, reason]);

  useEffect(() => {
    if (activeModal !== 'verify-email' || resendSeconds <= 0) return undefined;
    const timer = window.setTimeout(() => setResendSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [activeModal, resendSeconds]);

  useEffect(() => {
    if (activeModal !== 'verify-email' || verifyWaitSeconds <= 0) return undefined;
    const timer = window.setTimeout(() => setVerifyWaitSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [activeModal, verifyWaitSeconds]);

  if (activeModal !== 'verify-email') return null;

  const displayedError = errorState
    ? errorState.text || errorMessage(
      errorState.result,
      errorState.action,
      errorState.action === 'verify' ? verifyWaitSeconds : resendSeconds,
    )
    : '';

  const focusBox = (index) => {
    if (index >= 0 && index < OTP_LENGTH) {
      inputRefs.current[index]?.focus();
    }
  };

  const handleDigitChange = (index, rawValue) => {
    const cleaned = rawValue.replace(/\D/g, '');
    setErrorState(null);

    if (!cleaned) {
      setDigits((prev) => prev.map((d, i) => (i === index ? '' : d)));
      return;
    }

    if (cleaned.length > 1) {
      const next = [...digits];
      cleaned.slice(0, OTP_LENGTH - index).split('').forEach((char, offset) => {
        next[index + offset] = char;
      });
      setDigits(next);
      focusBox(Math.min(OTP_LENGTH - 1, index + cleaned.length));
      return;
    }

    setDigits((prev) => prev.map((d, i) => (i === index ? cleaned : d)));
    if (index < OTP_LENGTH - 1) focusBox(index + 1);
  };

  const handleDigitKeyDown = (index, event) => {
    if (event.key === 'Backspace') {
      if (digits[index]) {
        setDigits((prev) => prev.map((d, i) => (i === index ? '' : d)));
      } else if (index > 0) {
        setDigits((prev) => prev.map((d, i) => (i === index - 1 ? '' : d)));
        focusBox(index - 1);
      }
      setErrorState(null);
      event.preventDefault();
    } else if (event.key === 'ArrowLeft' && index > 0) {
      focusBox(index - 1);
    } else if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      focusBox(index + 1);
    }
  };

  const handlePaste = (event) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!pasted) return;
    event.preventDefault();
    const next = Array(OTP_LENGTH).fill('');
    pasted.split('').forEach((char, i) => {
      next[i] = char;
    });
    setDigits(next);
    setErrorState(null);
    focusBox(Math.min(OTP_LENGTH - 1, pasted.length));
  };

  const goToLogin = () => {
    if (redirectTimerRef.current) {
      window.clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }
    openModal('login', { email, verified: true });
  };

  const finish = () => {
    setDigits(Array(OTP_LENGTH).fill(''));
    setVerified(true);
    showToast('Xác minh email thành công. Vui lòng đăng nhập để tiếp tục.', 'success');
    redirectTimerRef.current = window.setTimeout(goToLogin, 900);
  };

  const handleVerify = async (event) => {
    event.preventDefault();
    if (busy || verifyWaitSeconds > 0) return;
    if (!hasCredentials) {
      setErrorState({ text: 'Thiếu thông tin phiên đăng ký hiện tại. Vui lòng quay lại bước đăng ký.' });
      return;
    }
    if (!/^\d{6}$/.test(otp)) {
      setErrorState({ text: 'Vui lòng nhập đủ mã OTP gồm 6 chữ số.' });
      return;
    }

    setBusy(true);
    setErrorState(null);
    const result = await verifyRegistrationEmail({ email, otp, password });
    setBusy(false);

    if (result.ok && result.status === 200 && result.data?.emailVerified === true) {
      finish();
      return;
    }

    const wait = waitSeconds(result);
    if (result.status === 409 && wait > 0) {
      setVerifyWaitSeconds(wait);
    }
    setErrorState({ result, action: 'verify' });
  };

  const handleResend = async () => {
    if (busy || resendSeconds > 0) return;
    if (!hasCredentials) {
      setErrorState({ text: 'Thiếu thông tin phiên đăng ký hiện tại. Vui lòng quay lại bước đăng ký.' });
      return;
    }

    setBusy(true);
    setErrorState(null);
    const result = await resendRegistrationOtp({ email, password });
    setBusy(false);

    if (result.ok && result.status === 202 && result.data?.emailVerified === false) {
      setDigits(Array(OTP_LENGTH).fill(''));
      setVerifyWaitSeconds(0);
      setResendSeconds(RESEND_SECONDS);
      showToast('Đã yêu cầu gửi mã xác minh mới tới email của bạn.', 'success');
      focusBox(0);
      return;
    }

    const wait = waitSeconds(result);
    if ((result.status === 429 || result.error?.code === 'RATE_LIMITED') && wait > 0) {
      setResendSeconds(wait);
    }
    setErrorState({ result, action: 'resend' });
  };

  const contextMessage = () => {
    if (!hasCredentials) {
      return 'Thiếu thông tin email hoặc mật khẩu của lần đăng ký hiện tại. Vui lòng quay lại bước đăng ký.';
    }
    if (reason === 'resend-verification') {
      return (
        <>
          Email <strong className="break-all text-[#0f1c26]">{email}</strong> đang chờ xác minh. Nhập mã 6 chữ số đã nhận hoặc bấm gửi lại mã mới (hiệu lực 5 phút).
        </>
      );
    }
    if (reason === 'delivery-unavailable') {
      return (
        <>
          Tài khoản <strong className="break-all text-[#0f1c26]">{email}</strong> đã ghi nhận chờ xác minh nhưng dịch vụ email đang bận. Vui lòng thử bấm gửi lại mã OTP.
        </>
      );
    }
    return (
      <>
        Nhập mã 6 chữ số đã gửi tới <strong className="break-all text-[#0f1c26]">{email}</strong>. Mã có hiệu lực trong 5 phút.
      </>
    );
  };

  return (
    <AuthShell
      titleId="verify-email-title"
      eyebrow="Bước 2 · Xác minh tài khoản"
      title="Xác minh email"
      onClose={closeModal}
      zIndexClass="z-[60]"
      maxWidthClass="max-w-[464px]"
    >
      <div className="mb-5 flex gap-3 rounded-xl border border-[#b9e2cf]/80 bg-[#e6f5ee]/85 p-3.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#d1f2e0] text-[#148a4a]">
          <Mail className="h-4 w-4" />
        </span>
        <p className="text-[12px] leading-5 text-[#4e5f6e]">{contextMessage()}</p>
      </div>

      {displayedError && (
        <p role="alert" className="mb-4 rounded-xl border border-rose-300/80 bg-rose-50/90 px-3.5 py-2.5 text-[12px] leading-5 text-rose-700">
          {displayedError}
        </p>
      )}

      {verified ? (
        <div role="status" className="py-5 text-center">
          <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-[#148a4a]" />
          <p className="font-semibold text-[#0f1c26]">Email đã được xác minh</p>
          <p className="mt-1 text-[12px] text-[#5c6b7a]">Đang chuyển tới màn hình đăng nhập…</p>
          <button
            type="button"
            onClick={goToLogin}
            className="mt-3 text-[12px] font-semibold text-[#148a4a] underline-offset-2 hover:underline"
          >
            Đăng nhập ngay
          </button>
        </div>
      ) : (
        <>
          <form onSubmit={handleVerify} className="space-y-4">
            <div>
              <p className="mb-1 text-[12px] font-semibold text-[#0f1c26]">Mã xác minh</p>
              <p className="mb-3 text-[11px] text-[#5c6b7a]">Nhập 6 chữ số từ hộp thư của bạn.</p>

              <div className="flex items-center justify-between gap-2 sm:gap-2.5" onPaste={handlePaste}>
                {digits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => { inputRefs.current[index] = el; }}
                    id={`verify-email-otp-${index}`}
                    type="text"
                    inputMode="numeric"
                    autoComplete={index === 0 ? 'one-time-code' : 'off'}
                    maxLength={1}
                    disabled={!hasCredentials || busy}
                    aria-label={`Chữ số OTP thứ ${index + 1}`}
                    aria-invalid={!!displayedError}
                    value={digit}
                    onChange={(event) => handleDigitChange(index, event.target.value)}
                    onKeyDown={(event) => handleDigitKeyDown(index, event)}
                    placeholder="•"
                    className="auth-otp-box h-12 w-full rounded-[12px] text-center font-mono text-[20px] font-bold disabled:opacity-60 sm:h-[52px]"
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={!hasCredentials || busy || verifyWaitSeconds > 0}
              className="auth-primary-btn flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[12px] px-4 text-[14px] font-bold focus:outline-none focus:ring-2 focus:ring-[#168c4c] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>
                {busy
                  ? 'Đang xác minh…'
                  : verifyWaitSeconds > 0
                    ? `Chờ ${formatDuration(verifyWaitSeconds)}`
                    : 'Xác nhận email'}
              </span>
            </button>
          </form>

          <div className="mt-5 text-center">
            <p className="text-[11px] text-[#5c6b7a]">Chưa nhận được email?</p>
            <button
              type="button"
              disabled={!hasCredentials || busy || resendSeconds > 0}
              onClick={handleResend}
              className="mt-1 inline-flex min-h-10 items-center gap-2 px-2 text-[12px] font-semibold text-[#148a4a] underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:text-[#7c8d99] disabled:no-underline"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
              <span>{resendSeconds > 0 ? `Gửi lại mã sau ${formatDuration(resendSeconds)}` : 'Gửi lại mã OTP'}</span>
            </button>
          </div>
        </>
      )}

      <div className="mt-4 border-t border-[#d8e6e3]/80 pt-3 text-center">
        <button
          type="button"
          onClick={() => openModal('register')}
          className="inline-flex min-h-10 items-center gap-1 px-2 text-[12px] text-[#5c6b7a] transition-colors hover:text-[#0f1c26]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Quay lại đăng ký</span>
        </button>
      </div>
    </AuthShell>
  );
};
