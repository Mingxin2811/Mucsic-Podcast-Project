import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation, matchPath } from 'react-router-dom';
import {
  Search, Bell, ChevronRight,
  User, Shield, Sparkles, LogIn, LogOut, ChevronDown, LayoutDashboard
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { UserAvatar } from '../common/UserAvatar';
import { ROUTES, ROUTE_META } from '../../router/routes';

// Map pathname → tên breadcrumb
const getBreadcrumb = (pathname, search = '') => {
  const tab = new URLSearchParams(search).get('tab');
  if (pathname === ROUTES.PLAYLISTS && tab === 'favorites') {
    return 'Bài hát yêu thích';
  }
  if (pathname === ROUTES.SEARCH && tab === 'podcasts') {
    return 'Khám phá Podcast';
  }
  const route = Object.keys(ROUTE_META).find((path) => matchPath({ path, end: true }, pathname));
  return ROUTE_META[route || ROUTES.HOME].label;
};

export const Header = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, isAuthLoading, isLoggingOut, logout, openModal } = useAuth();
  const [searchValue, setSearchValue] = useState('');
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const accountMenuRef = useRef(null);

  useEffect(() => {
    if (!showAccountMenu) return;
    const closeOnOutsideClick = (event) => {
      if (!accountMenuRef.current?.contains(event.target)) setShowAccountMenu(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, [showAccountMenu]);

  useEffect(() => {
    if (location.pathname === ROUTES.SEARCH) {
      setSearchValue(new URLSearchParams(location.search).get('q') || '');
    } else {
      setSearchValue('');
    }
  }, [location.pathname, location.search]);

  const breadcrumb = getBreadcrumb(location.pathname, location.search);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = searchValue.trim();
    if (trimmed) {
      navigate(`${ROUTES.SEARCH}?q=${encodeURIComponent(trimmed)}`);
    } else if (location.pathname === ROUTES.SEARCH) {
      navigate(ROUTES.SEARCH);
    }
  };

  return (
    <header className="h-20 bg-[#0e1015] border-b border-[#1c202a] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sm:gap-4 lg:gap-6 sticky top-0 z-30 select-none">
      {/* Left: Breadcrumbs */}
      <div className="hidden md:flex items-center gap-2 text-sm text-gray-400 flex-shrink-0 whitespace-nowrap">
        <button
          onClick={() => navigate(ROUTES.HOME)}
          className="hover:text-white transition-colors hidden lg:inline"
        >
          Trang chủ
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-gray-600 hidden lg:block" />
        <span className="text-white font-medium bg-[#1a1e27] px-3 py-1 rounded-full text-xs border border-[#272d3b]">
          {breadcrumb}
        </span>
      </div>

      {/* Center: Search Bar */}
      <form onSubmit={handleSearchSubmit} className="flex-1 min-w-0 max-w-xl relative">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 sm:left-4 pointer-events-none" />
          <input
            type="text"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder="Bạn muốn nghe bài hát, nghệ sĩ hay podcast nào?..."
            className="w-full bg-[#161922] hover:bg-[#1a1e2a] focus:bg-[#1b202e] text-sm text-white placeholder-gray-500 pl-10 sm:pl-11 pr-4 sm:pr-20 py-2.5 rounded-full border border-[#242938] focus:border-[#2fd17b]/60 focus:ring-1 focus:ring-[#2fd17b]/40 outline-none transition-all duration-200"
          />
          <button
            type="submit"
            className="hidden sm:inline-flex absolute right-3 text-xs bg-[#242938] hover:bg-[#2fd17b] hover:text-black text-gray-300 px-2.5 py-1 rounded-full transition-colors"
          >
            Enter
          </button>
        </div>
      </form>

      {/* Right Actions */}
      <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
        {/* Notifications */}
        <div className="relative">
          <button
            title="Thông báo hệ thống"
            className="w-10 h-10 rounded-full bg-[#161922] hover:bg-[#202534] border border-[#242938] flex items-center justify-center text-gray-300 hover:text-white transition-colors"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#2fd17b] ring-2 ring-[#0e1015]" />
          </button>
        </div>

        {/* Account & Auth Actions */}
        {isAuthLoading ? (
          <div className="h-10 w-32 rounded-full bg-[#161922] border border-[#242938] animate-pulse" />
        ) : currentUser ? (
          <div ref={accountMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowAccountMenu(!showAccountMenu)}
              className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-full bg-[#161922] hover:bg-[#1d2230] border border-[#242938] transition-colors"
            >
              <UserAvatar
                src={currentUser.avatarUrl || currentUser.avatar_url}
                alt={currentUser.username}
                className="w-7 h-7 rounded-full border border-[#2fd17b]/50"
                iconClassName="w-3.5 h-3.5 text-[#2fd17b]"
              />
              <div className="text-left leading-tight hidden sm:block">
                <p className="text-xs font-semibold text-white max-w-[120px] truncate">{currentUser.username}</p>
                <p className="text-[10px] text-[#2fd17b] font-medium capitalize">{currentUser.role}</p>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
            </button>

            {showAccountMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-[#181b24] rounded-2xl border border-[#292f40] py-2 z-50 text-xs">
                <div className="px-4 py-2.5 border-b border-[#242938]">
                  <p className="font-semibold text-white truncate">{currentUser.username}</p>
                  <p className="text-[11px] text-gray-400 truncate">{currentUser.email}</p>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#132c21] text-[#2fd17b] font-semibold capitalize">
                      {currentUser.role}
                    </span>
                    {(currentUser.creatorStatus || currentUser.creator_status) === 'pending' && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#242938] text-amber-300">
                        Chờ duyệt Creator
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-1 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => { navigate(ROUTES.PROFILE); setShowAccountMenu(false); }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#202534] flex items-center gap-2 text-gray-200"
                  >
                    <User className="w-4 h-4 text-[#2fd17b]" />
                    <span>Hồ sơ cá nhân</span>
                  </button>

                  {(currentUser.role === 'creator' || currentUser.role === 'admin') && (
                    <button
                      type="button"
                      onClick={() => { navigate(ROUTES.CREATOR_STUDIO); setShowAccountMenu(false); }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#202534] flex items-center gap-2 text-gray-200"
                    >
                      <LayoutDashboard className="w-4 h-4 text-[#2fd17b]" />
                      <span>Creator Studio</span>
                    </button>
                  )}

                  {currentUser.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => { navigate(ROUTES.ADMIN); setShowAccountMenu(false); }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#202534] flex items-center gap-2 text-amber-300"
                    >
                      <Shield className="w-4 h-4 text-amber-400" />
                      <span>Admin Portal</span>
                    </button>
                  )}
                </div>

                <div className="border-t border-[#242938] mt-1 pt-1 px-1">
                  <button
                    type="button"
                    disabled={isLoggingOut}
                    onClick={async () => {
                      await logout();
                      setShowAccountMenu(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-rose-400 hover:bg-rose-950/20 flex items-center gap-2 disabled:opacity-50"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{isLoggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openModal('login')}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#161922] hover:bg-[#1d2230] border border-[#242938] text-xs font-semibold text-white transition-colors"
            >
              <LogIn className="w-3.5 h-3.5 text-[#2fd17b]" />
              <span>Đăng nhập</span>
            </button>
            <button
              type="button"
              onClick={() => openModal('register')}
              className="hidden sm:flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#2fd17b] hover:bg-[#26b86b] text-xs font-bold text-black transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Đăng ký</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
