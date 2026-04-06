import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { FiMenu, FiBell, FiUser, FiLogOut, FiSettings, FiSearch, FiMaximize, FiGlobe, FiMail, FiEye } from "react-icons/fi";
import { logout } from "../../store/slices/authSlice";
import { authService } from "../../services/authService";
import { ROLES } from '../../utils/constants';
import notificationService from '../../services/notificationService';
import { formatRelativeTime } from '../../utils/helpers';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../../components/ui/alert-dialog";

const Navbar = ({ onMenuClick, isSidebarPinned }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const canViewNotifications = useMemo(() => (
    [ROLES.ADMIN, ROLES.SUPER_ADMIN, ROLES.COUNSELLOR, ROLES.AGENT, ROLES.AGENT_STAFF].includes(user?.role)
  ), [user?.role]);

  const fetchNotifications = useCallback(async () => {
    if (!canViewNotifications) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    try {
      setNotificationLoading(true);
      const response = await notificationService.getMyNotifications(20);
      const payload = response?.data || {};
      setNotifications(payload.notifications || []);
      setUnreadCount(payload.unreadCount || 0);
    } catch (error) {
      console.error('Failed to fetch notifications', error);
    } finally {
      setNotificationLoading(false);
    }
  }, [canViewNotifications]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  useEffect(() => {
    if (!canViewNotifications) return;
    const interval = setInterval(() => {
      fetchNotifications();
    }, 30000);

    return () => clearInterval(interval);
  }, [canViewNotifications, fetchNotifications]);

  const markNotificationRead = useCallback(async (notification) => {
    if (!notification || notification.isRead) return;

    try {
      await notificationService.markAsRead(notification._id);
      setNotifications((prev) => prev.map((item) => (
        item._id === notification._id
          ? { ...item, isRead: true, readAt: new Date().toISOString() }
          : item
      )));
      setUnreadCount((prev) => Math.max(prev - 1, 0));
    } catch (error) {
      console.error('Failed to mark notification as read', error);
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    if (!notifications.length || unreadCount === 0) return;
    try {
      await notificationService.markAllAsRead();
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true, readAt: item.readAt || new Date().toISOString() })));
      setUnreadCount(0);
    } catch (error) {
      console.error('Failed to mark all notifications as read', error);
    }
  }, [notifications.length, unreadCount]);

  const resolveNotificationPath = useCallback((notification) => {
    const redirectPath = notification?.metadata?.redirectPath;
    if (typeof redirectPath === 'string' && redirectPath.trim()) {
      return redirectPath.trim();
    }

    const applicationId = notification?.metadata?.applicationId;
    if (applicationId) {
      return `/applications/${applicationId}`;
    }

    if (
      notification?.type === 'partner_application_submitted' ||
      notification?.metadata?.agentApplicationId
    ) {
      return '/agent-application';
    }

    if (notification?.type === 'student_registration' || notification?.metadata?.studentId) {
      return `/students/${notification.metadata.studentId}`;
    }

    return null;
  }, []);

  const handleNotificationClick = useCallback(async (notification) => {
    await markNotificationRead(notification);
    const targetPath = resolveNotificationPath(notification);
    if (targetPath) {
      navigate(targetPath);
      setShowNotifications(false);
    }
  }, [markNotificationRead, navigate, resolveNotificationPath]);

  const handleViewAllNotifications = useCallback(() => {
    navigate('/notifications');
    setShowNotifications(false);
  }, [navigate]);

  const handleLogoutConfirm = () => {
    setShowLogoutConfirm(true);
    setShowDropdown(false);
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch (error) {
      console.error('Logout API error:', error);
    } finally {
      dispatch(logout());
      navigate("/");
    }
  };

  const toggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  };

  return (
    <nav className={`h-16 bg-white border-b border-gray-100 fixed top-0 right-0 left-0 ${isSidebarPinned ? 'md:left-72' : 'md:left-20'} z-50 transition-all duration-300`}>
      <div className="h-full px-4 lg:px-8 flex items-center justify-between">
        {/* Left side: Menu & Search */}
        <div className="flex items-center flex-1 max-w-xl gap-4">
          <button
            onClick={onMenuClick}
            className="p-2 rounded-xl text-gray-500 hover:bg-gray-50 md:hidden transition-colors"
          >
            <FiMenu size={22} />
          </button>

          {/* Search Bar - Professional Look */}
          <div className="hidden sm:flex items-center flex-1 max-w-md relative group">
            <FiSearch className="absolute left-4 text-gray-400 group-focus-within:text-primary-500 transition-colors" size={18} />
            <input
              type="text"
              placeholder="Search ..."
              className="w-full bg-gray-50 border-none rounded-2xl py-2.5 pl-11 pr-16 text-sm focus:ring-2 focus:ring-primary-500/20 focus:bg-white transition-all outline-none"
            />
          </div>
        </div>

        {/* Right side: Actions & Profile */}
        <div className="flex items-center space-x-1 lg:space-x-2">
          {/* Action Icons Cluster */}
          <div className="hidden lg:flex items-center space-x-1 border-r border-gray-100 pr-4 mr-2">
            <button
              onClick={toggleFullScreen}
              className="p-2 text-gray-500 hover:text-gray-900 hover:bg-gray-50 rounded-xl transition-all"
              title="Fullscreen"
            >
              <FiMaximize size={20} />
            </button>
            {[ROLES.ADMIN, ROLES.SUPER_ADMIN].includes(user?.role) && (
              <button 
                onClick={async () => {
                  // Open window immediately to avoid popup blocker
                  const win = window.open('about:blank', '_blank');
                  if (!win) {
                    alert('Please allow popups for this site');
                    return;
                  }
                  
                  try {
                    const res = await authService.generateWebmailTicket();
                    if (res?.success && res.data?.ticketId) {
                      win.location.href = `/api/auth/webmail-login/${res.data.ticketId}`;
                    } else {
                      win.close();
                    }
                  } catch (err) {
                    win.close();
                    console.error('Failed to generate webmail ticket', err);
                  }
                }}
                className="p-2 text-gray-500 hover:text-primary-600 hover:bg-gray-100 rounded-xl transition-all relative group" 
                title="Webmail Login"
              >
                <FiMail size={20} className="group-hover:scale-110 transition-transform" />
                <span className="absolute top-2 right-2 h-2 w-2 bg-primary-500 rounded-full border-2 border-white"></span>
              </button>
            )}
          </div>

          {/* Notifications */}
          <div className="relative">
            <button
              onClick={() => {
                const nextOpenState = !showNotifications;
                if (nextOpenState) fetchNotifications();
                setShowNotifications(!showNotifications);
                setShowDropdown(false);
              }}
              className="p-2 text-gray-500 hover:text-gray-100 hover:bg-gray-50 rounded-xl transition-all relative"
            >
              <FiBell size={20} />
              {unreadCount > 0 && <span className="absolute top-2 right-2 h-2 w-2 bg-red-500 rounded-full border-2 border-white"></span>}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-3 w-80 bg-white rounded-2xl shadow-xl border border-gray-100 py-3 z-50 animate-in fade-in slide-in-from-top-2">
                <div className="px-5 py-2 border-b border-gray-50 mb-2 flex justify-between items-center">
                  <h3 className="font-bold text-gray-900">Notifications</h3>
                  <button
                    className="text-[10px] font-bold text-primary-600 uppercase tracking-wider disabled:opacity-50"
                    onClick={markAllNotificationsRead}
                    disabled={unreadCount === 0}
                  >
                    Mark all as read
                  </button>
                </div>
                <div className="max-h-96 overflow-y-auto px-2">
                  {notificationLoading ? (
                    <div className="px-4 py-10 text-center text-sm text-gray-400 font-medium">Loading notifications...</div>
                  ) : notifications.length === 0 ? (
                    <div className="px-4 py-12 text-center">
                      <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-3">
                        <FiBell className="text-gray-300" size={24} />
                      </div>
                      <p className="text-sm text-gray-400 font-medium">No new notifications</p>
                    </div>
                  ) : (
                    notifications.map((notification) => (
                      <div
                        key={notification._id}
                        className={`w-full text-left px-3 py-2 rounded-xl transition-colors ${notification.isRead ? 'bg-white hover:bg-gray-50' : 'bg-blue-50/70 hover:bg-blue-50'}`}
                      >
                        <div className="flex items-start gap-2">
                          {!notification.isRead && <span className="mt-1.5 h-2 w-2 bg-primary-500 rounded-full shrink-0" />}
                          {notification.isRead && <span className="mt-1.5 h-2 w-2 bg-transparent rounded-full shrink-0" />}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-gray-800 truncate">{notification.title}</p>
                            <p className="text-[11px] text-gray-600 mt-0.5 line-clamp-2 leading-relaxed">{notification.message}</p>
                            <p className="text-[10px] text-gray-400 font-medium mt-1">
                              {formatRelativeTime(notification.createdAt)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleNotificationClick(notification)}
                            className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md border border-gray-200 text-[10px] font-bold uppercase tracking-wide text-gray-700 hover:bg-gray-50"
                          >
                            <FiEye size={12} />
                            View
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <div className="px-5 pt-2 mt-2 border-t border-gray-50">
                  <button
                    type="button"
                    onClick={handleViewAllNotifications}
                    className="w-full text-left text-xs font-bold text-primary-600 uppercase tracking-wider"
                  >
                    View all notifications
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* User menu */}
          <div className="relative pl-2">
            <button
              onClick={() => {
                setShowDropdown(!showDropdown);
                setShowNotifications(false);
              }}
              className="flex items-center gap-3 p-1 rounded-2xl hover:bg-gray-50 transition-all border border-transparent hover:border-gray-100"
            >
              <div className="h-9 w-9 rounded-2xl bg-primary-500 flex items-center justify-center text-white font-bold shadow-lg shadow-primary-500/20 overflow-hidden shrink-0">
                <span className="text-sm">
                  {user?.name?.charAt(0).toUpperCase() || user?.email?.charAt(0).toUpperCase() || 'U'}
                </span>
              </div>
              <div className="hidden xl:block text-left mr-2">
                <p className="text-sm font-bold text-gray-900 leading-tight">
                  {user?.name || 'Admin'}
                </p>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-0.5">
                  {user?.role?.replace("_", " ")}
                </p>
              </div>
            </button>

            {showDropdown && (
              <div className="absolute right-0 mt-3 w-56 bg-white rounded-2xl shadow-xl border border-gray-50 py-3 z-[100] animate-in fade-in slide-in-from-top-2">
                <div className="px-5 py-3 border-b border-gray-50 mb-2">
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Account</p>
                </div>
                <button
                  onClick={() => {
                    navigate("/profile");
                    setShowDropdown(false);
                  }}
                  className="w-full flex items-center px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-primary-600 transition-colors"
                >
                  <FiUser className="mr-3 text-gray-400" size={18} />
                  My Profile
                </button>
                {user?.role === ROLES.SUPER_ADMIN && (
                  <button
                    onClick={() => {
                      navigate("/settings");
                      setShowDropdown(false);
                    }}
                    className="w-full flex items-center px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-primary-600 transition-colors"
                  >
                    <FiSettings className="mr-3 text-gray-400" size={18} />
                    System Settings
                  </button>
                )}
                <div className="my-2 border-t border-gray-50 mx-4" />
                <button
                  onClick={handleLogoutConfirm}
                  className="w-full flex items-center px-5 py-2.5 text-sm font-bold text-red-500 hover:bg-red-50 transition-colors"
                >
                  <FiLogOut className="mr-3" size={18} />
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Click outside to close dropdowns */}
      {(showDropdown || showNotifications) && (
        <div
          className="fixed inset-0 z-[-1]"
          onClick={() => {
            setShowDropdown(false);
            setShowNotifications(false);
          }}
        ></div>
      )}

      {/* Logout Confirmation AlertDialog */}
      <AlertDialog open={showLogoutConfirm} onOpenChange={setShowLogoutConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Logout</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to logout? You'll need to login again to access your account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleLogout}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-500"
            >
              Logout
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </nav>
  );
};

export default Navbar;
