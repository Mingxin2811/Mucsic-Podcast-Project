/**
 * ProtectedRoute.jsx — Bảo vệ các route yêu cầu xác thực hoặc quyền cụ thể.
 *
 * Hành vi:
 *  - Trong khi đang khôi phục phiên từ /api/auth/me → hiển thị trạng thái chờ
 *  - Nếu chưa đăng nhập và route yêu cầu auth → mở modal Login rồi redirect về /
 *  - Nếu đã đăng nhập nhưng role không đủ quyền → redirect về / với thông báo
 *  - Nếu đủ điều kiện → render children bình thường
 */

import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export const ProtectedRoute = ({ children, requiresAuth, allowedRoles }) => {
  const { currentUser, isAuthLoading, openModal } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (!isAuthLoading && requiresAuth && !currentUser) {
      openModal('login');
    }
  }, [isAuthLoading, requiresAuth, currentUser, openModal]);

  if (isAuthLoading) {
    return (
      <div className="flex min-h-[240px] items-center justify-center gap-2 text-sm text-gray-400">
        <Loader2 className="h-5 w-5 animate-spin text-[#2fd17b]" />
        <span>Đang kiểm tra phiên đăng nhập...</span>
      </div>
    );
  }

  if (requiresAuth && !currentUser) {
    return <Navigate to="/" state={{ from: location }} replace />;
  }

  if (allowedRoles && currentUser && !allowedRoles.includes(currentUser.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
};
