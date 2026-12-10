import React, { useEffect, useState } from 'react';
import { User } from 'lucide-react';

export const UserAvatar = ({ src, alt, className = 'w-8 h-8 rounded-full', iconClassName = 'w-4 h-4 text-[#2fd17b]' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        aria-label={alt}
        className={`${className} flex items-center justify-center bg-[#182230] text-[#2fd17b] flex-shrink-0`}
      >
        <User className={iconClassName} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className={`${className} object-cover flex-shrink-0`}
    />
  );
};
