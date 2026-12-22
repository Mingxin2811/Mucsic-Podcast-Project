import React from 'react';

export const SoundwaveOverlay = ({ className = '' }) => (
  <div
    className={`absolute inset-0 bg-black/60 flex items-center justify-center gap-0.5 pointer-events-none ${className}`}
    aria-hidden="true"
  >
    <span className="w-1 bg-[#2fd17b] rounded-full animate-soundwave-1" />
    <span className="w-1 bg-[#2fd17b] rounded-full animate-soundwave-2" />
    <span className="w-1 bg-[#2fd17b] rounded-full animate-soundwave-3" />
  </div>
);

export const SoundwaveBars = ({ className = '' }) => (
  <span
    className={`inline-flex items-center justify-center gap-0.5 h-[18px] ${className}`}
    aria-hidden="true"
  >
    <span className="w-1 bg-[#2fd17b] rounded-full animate-soundwave-1" />
    <span className="w-1 bg-[#2fd17b] rounded-full animate-soundwave-2" />
    <span className="w-1 bg-[#2fd17b] rounded-full animate-soundwave-3" />
  </span>
);
