import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import authBg from '../../assets/auth-bg.jpg';

/**
 * Shared full-screen backdrop and frosted-glass card shell for all auth modals
 * (Login, Register, Email OTP Verification, Reset Password).
 */
export const AuthShell = ({
  titleId,
  eyebrow,
  title,
  onClose,
  zIndexClass = 'z-50',
  maxWidthClass = 'max-w-[460px]',
  children,
}) => {
  useEffect(() => {
    if (!onClose) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex min-h-screen items-center justify-center overflow-y-auto bg-[#0e2633] px-4 py-16 text-[#0f1c26] sm:py-10`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      {/* Full-bleed atmospheric wave background */}
      <img
        src={authBg}
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover object-center select-none"
      />

      {/* Harmonized deep teal-ocean gradient & soft emerald ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 76% 24%, rgba(47, 209, 123, 0.14) 0%, transparent 48%), linear-gradient(155deg, rgba(10, 29, 43, 0.34) 0%, rgba(18, 54, 52, 0.2) 50%, rgba(7, 23, 30, 0.42) 100%)',
        }}
      />

      {/* Top-left Soundwave Brand Header (Figma SCR06 / SCR07 / SCR11) */}
      <div className="fixed left-5 top-5 z-10 flex h-10 items-center gap-2.5 select-none sm:left-10 sm:top-8">
        <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[11px] bg-[#2fd17b] font-bold text-[#07160d] shadow-[0_6px_20px_rgba(47,209,123,0.4)]">
          S
        </span>
        <span className="font-['Plus_Jakarta_Sans'] text-[14px] font-bold tracking-[0.04em] text-white/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.35)]">
          SOUNDWAVE
        </span>
      </div>

      {/* Centered Frosted Glass Card */}
      <section
        className={`auth-card-glass relative z-10 w-full ${maxWidthClass} rounded-[20px] px-6 py-7 sm:px-8 sm:py-7`}
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            {eyebrow && (
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#148a4a]">
                {eyebrow}
              </p>
            )}
            <h1
              id={titleId}
              className="font-['Plus_Jakarta_Sans'] text-[20px] font-bold tracking-[-0.01em] text-[#0f1c26]"
            >
              {title}
            </h1>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="-mr-1.5 -mt-1 rounded-full p-2 text-[#64748b] transition-colors hover:bg-[#0f1c26]/5 hover:text-[#0f1c26]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {children}
      </section>
    </div>
  );
};
