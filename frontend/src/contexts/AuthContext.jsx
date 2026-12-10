import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { INITIAL_USERS } from '../mockData';
import {
  fetchCsrfToken,
  fetchCurrentUser,
  loginAccount,
  logoutSession,
  registerListener,
  requestJson,
} from '../api/services/auth';

const AuthContext = createContext();

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export const AuthProvider = ({ children }) => {
  const [users, setUsers] = useState(() => {
    const saved = localStorage.getItem('soundwave_users');
    return saved ? JSON.parse(saved) : INITIAL_USERS;
  });

  const [currentUser, setCurrentUser] = useState(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Modal system (SCR06, SCR07, SCR11, etc.)
  const [activeModal, setActiveModal] = useState(null);
  const [modalPayload, setModalPayload] = useState(null);

  // Toast feedback system
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  // Simulated OTP Console Store (used only by unimplemented forgot-password mock)
  const [lastConsoleOtp, setLastConsoleOtp] = useState(null);

  // CSRF token kept strictly in memory (never persisted to localStorage)
  const csrfTokenRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('soundwave_users', JSON.stringify(users));
  }, [users]);

  const showToast = useCallback((message, type = 'success') => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), message, type });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4000);
  }, []);

  const openModal = useCallback((modalName, payload = null) => {
    setActiveModal(modalName);
    setModalPayload(payload);
  }, []);

  const closeModal = useCallback(() => {
    setActiveModal(null);
    setModalPayload(null);
  }, []);

  const handleUnauthorized = useCallback((message) => {
    csrfTokenRef.current = null;
    setCurrentUser(null);
    showToast(
      message || 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.',
      'error',
    );
    openModal('login');
  }, [openModal, showToast]);

  const ensureCsrfToken = useCallback(async ({ forceRefresh = false } = {}) => {
    if (!forceRefresh && csrfTokenRef.current) {
      return { ok: true, token: csrfTokenRef.current };
    }

    const result = await fetchCsrfToken();
    if (result.ok && result.data?.csrfToken) {
      csrfTokenRef.current = result.data.csrfToken;
      return { ok: true, token: result.data.csrfToken };
    }

    csrfTokenRef.current = null;
    return {
      ok: false,
      expired: result.status === 401,
      result,
    };
  }, []);

  const refreshCurrentUser = useCallback(async ({ silent = false } = {}) => {
    const result = await fetchCurrentUser();
    if (result.ok && result.data) {
      setCurrentUser(result.data);
      await ensureCsrfToken();
      return { ok: true, user: result.data };
    }

    csrfTokenRef.current = null;
    setCurrentUser(null);
    if (!silent && result.status === 401) {
      handleUnauthorized();
    }
    return { ok: false, result };
  }, [ensureCsrfToken, handleUnauthorized]);

  // Restore session from HttpOnly cookie on initial SPA load
  useEffect(() => {
    let active = true;
    localStorage.removeItem('soundwave_token');
    localStorage.removeItem('soundwave_current_user');

    (async () => {
      const result = await fetchCurrentUser();
      if (!active) return;

      if (result.ok && result.data) {
        setCurrentUser(result.data);
        const csrfResult = await fetchCsrfToken();
        if (active && csrfResult.ok && csrfResult.data?.csrfToken) {
          csrfTokenRef.current = csrfResult.data.csrfToken;
        }
      } else {
        csrfTokenRef.current = null;
        setCurrentUser(null);
      }

      if (active) {
        setIsAuthLoading(false);
      }
    })();

    return () => {
      active = false;
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const result = await loginAccount({ email, password });
    if (result.ok && result.data) {
      setCurrentUser(result.data);
      csrfTokenRef.current = null;
      await ensureCsrfToken({ forceRefresh: true });
      showToast(`Đăng nhập thành công! Chào mừng ${result.data.username}`, 'success');
      closeModal();
    }
    return result;
  }, [closeModal, ensureCsrfToken, showToast]);

  const logout = useCallback(async () => {
    if (isLoggingOut) return false;
    setIsLoggingOut(true);

    try {
      const csrfResult = await ensureCsrfToken();
      if (!csrfResult.ok) {
        if (csrfResult.expired) {
          setCurrentUser(null);
          csrfTokenRef.current = null;
          showToast('Phiên đăng nhập đã hết hạn hoặc đã được đăng xuất.', 'info');
          return true;
        }
        showToast(
          csrfResult.result?.status === 0
            ? 'Không kết nối được máy chủ để đăng xuất.'
            : 'Không thể lấy mã bảo mật CSRF. Vui lòng thử lại.',
          'error',
        );
        return false;
      }

      let result = await logoutSession(csrfResult.token);

      if (result.status === 403) {
        const refreshed = await ensureCsrfToken({ forceRefresh: true });
        if (refreshed.ok) {
          result = await logoutSession(refreshed.token);
        } else if (refreshed.expired) {
          setCurrentUser(null);
          csrfTokenRef.current = null;
          showToast('Phiên đăng nhập đã hết hạn hoặc đã được đăng xuất.', 'info');
          return true;
        }
      }

      if (result.ok || result.status === 204) {
        csrfTokenRef.current = null;
        setCurrentUser(null);
        showToast('Đã đăng xuất khỏi hệ thống', 'info');
        return true;
      }

      if (result.status === 401) {
        csrfTokenRef.current = null;
        setCurrentUser(null);
        showToast('Phiên đăng nhập đã hết hạn hoặc đã được thu hồi.', 'info');
        return true;
      }

      showToast(
        result.status === 0
          ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
          : result.error?.message || 'Không thể đăng xuất lúc này. Vui lòng thử lại.',
        'error',
      );
      return false;
    } finally {
      setIsLoggingOut(false);
    }
  }, [ensureCsrfToken, isLoggingOut, showToast]);

  const authorizedFetch = useCallback(async (url, options = {}) => {
    const method = (options.method || 'GET').toUpperCase();
    const needsCsrf = WRITE_METHODS.has(method);
    const baseHeaders = { ...(options.headers || {}) };

    if (needsCsrf) {
      const csrfResult = await ensureCsrfToken();
      if (!csrfResult.ok) {
        if (csrfResult.expired) {
          handleUnauthorized();
          return { ok: false, status: 401, data: null, error: { code: 'UNAUTHENTICATED' } };
        }
        return csrfResult.result;
      }
      baseHeaders['X-CSRF-Token'] = csrfResult.token;
    }

    let result = await requestJson(url, { ...options, method, headers: baseHeaders });

    if (needsCsrf && result.status === 403) {
      const refreshed = await ensureCsrfToken({ forceRefresh: true });
      if (refreshed.ok) {
        result = await requestJson(url, {
          ...options,
          method,
          headers: { ...(options.headers || {}), 'X-CSRF-Token': refreshed.token },
        });
      } else if (refreshed.expired) {
        handleUnauthorized();
        return { ok: false, status: 401, data: null, error: { code: 'UNAUTHENTICATED' } };
      }
    }

    if (result.status === 401) {
      handleUnauthorized();
    }

    return result;
  }, [ensureCsrfToken, handleUnauthorized]);

  const register = registerListener;

  // Generate 6-digit OTP and simulate printing to server console (for unimplemented forgot-password mock)
  const generateConsoleOtp = (email, action = 'Xác thực') => {
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const logMessage = `[AUTH OTP CONSOLE] ${action} - Email: ${email} -> OTP: ${otp}`;
    console.log(`%c${logMessage}`, 'color: #2fd17b; font-weight: bold; background: #111; padding: 4px;');
    setLastConsoleOtp({ email, otp, action, time: new Date().toLocaleTimeString() });
    return otp;
  };

  const resetPassword = (email) => {
    const userIndex = users.findIndex(u => u.email.toLowerCase() === email.toLowerCase());
    if (userIndex === -1) {
      showToast('Không tìm thấy tài khoản với email này', 'error');
      return false;
    }
    showToast('Mật khẩu đã được cập nhật thành công! Vui lòng đăng nhập lại.', 'success');
    return true;
  };

  const applyCreator = ({ channel_name, bio }) => {
    if (!currentUser) return;
    const updated = {
      ...currentUser,
      creatorStatus: 'pending',
      creator_status: 'pending',
      channelName: channel_name,
      channel_name,
      bio,
    };
    setCurrentUser(updated);
    setUsers(prev => prev.map(u => u.id === currentUser.id ? updated : u));
    showToast('Hồ sơ đăng ký Creator đã được gửi và đang chờ Admin duyệt!', 'success');
  };

  const adminReviewCreator = (userId, decision) => {
    setUsers(prev => prev.map(u => {
      if (u.id === userId) {
        return {
          ...u,
          role: decision === 'approved' ? 'creator' : 'listener',
          creator_status: decision === 'approved' ? 'approved' : 'rejected',
        };
      }
      return u;
    }));

    if (currentUser?.id === userId) {
      setCurrentUser(prev => ({
        ...prev,
        role: decision === 'approved' ? 'creator' : 'listener',
        creatorStatus: decision === 'approved' ? 'approved' : 'rejected',
        creator_status: decision === 'approved' ? 'approved' : 'rejected',
      }));
    }
    showToast(`Đã ${decision === 'approved' ? 'phê duyệt' : 'từ chối'} yêu cầu Creator`, 'info');
  };

  const adminToggleUserStatus = (userId) => {
    setUsers(prev => prev.map(u => {
      if (u.id === userId) {
        const isLocked = !!u.deleted_at;
        return {
          ...u,
          deleted_at: isLocked ? null : new Date().toISOString(),
        };
      }
      return u;
    }));
    showToast('Đã cập nhật trạng thái tài khoản thành công', 'info');
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isAuthLoading,
        isLoggingOut,
        users,
        activeModal,
        modalPayload,
        toast,
        lastConsoleOtp,
        login,
        logout,
        register,
        ensureCsrfToken,
        authorizedFetch,
        refreshCurrentUser,
        handleUnauthorized,
        resetPassword,
        applyCreator,
        adminReviewCreator,
        adminToggleUserStatus,
        generateConsoleOtp,
        openModal,
        closeModal,
        showToast,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
