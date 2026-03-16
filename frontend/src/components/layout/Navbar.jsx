import React, { useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { FiMenu, FiBell, FiUser, FiLogOut, FiSettings, FiSearch, FiMaximize, FiGlobe, FiMail } from "react-icons/fi";
import { logout } from "../../store/slices/authSlice";
import { authService } from "../../services/authService";
import { ROLES } from '../../utils/constants';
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
            <button className="p-2 text-gray-500 hover:text-gray-900 hover:bg-gray-50 rounded-xl transition-all relative" title="Messages">
              <FiMail size={20} />
              <span className="absolute top-2 right-2 h-2 w-2 bg-red-500 rounded-full border-2 border-white"></span>
            </button>
          </div>

          {/* Notifications */}
          <div className="relative">
            <button
              onClick={() => {
                setShowNotifications(!showNotifications);
                setShowDropdown(false);
              }}
              className="p-2 text-gray-500 hover:text-gray-100 hover:bg-gray-50 rounded-xl transition-all relative"
            >
              <FiBell size={20} />
              <span className="absolute top-2 right-2 h-2 w-2 bg-red-500 rounded-full border-2 border-white"></span>
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-3 w-80 bg-white rounded-2xl shadow-xl border border-gray-100 py-3 z-50 animate-in fade-in slide-in-from-top-2">
                <div className="px-5 py-2 border-b border-gray-50 mb-2 flex justify-between items-center">
                  <h3 className="font-bold text-gray-900">Notifications</h3>
                  <button className="text-[10px] font-bold text-primary-600 uppercase tracking-wider">Mark all as read</button>
                </div>
                <div className="max-h-96 overflow-y-auto px-2">
                  <div className="px-4 py-12 text-center">
                    <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-3">
                      <FiBell className="text-gray-300" size={24} />
                    </div>
                    <p className="text-sm text-gray-400 font-medium">No new notifications</p>
                  </div>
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
