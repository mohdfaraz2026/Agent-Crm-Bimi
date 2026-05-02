import React, { useState, useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { selectSettings } from "../../store/slices/settingsSlice";
import {
  FiHome,
  FiUsers,
  FiBook,
  FiFileText,
  FiBell,
  FiDollarSign,
  FiSettings,
  FiShield,
  FiGrid,
  FiUserCheck,
  FiTrendingUp,
  FiLock,
  FiSearch,
  FiHeart,
  FiBookOpen,
  FiChevronUp,
  FiMail,
  FiCalendar,
  FiMessageSquare,
} from "react-icons/fi";
import { FiChevronDown, FiLogOut, FiLayers } from "react-icons/fi";
import { TbPinnedFilled, TbPinned } from "react-icons/tb";
import { logout } from "../../store/slices/authSlice";
import { authService } from "../../services/authService";
import { departmentService } from "../../services/departmentService";
import { ROLES } from "../../utils/constants";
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

// Custom scrollbar style removed or moved to CSS if necessary


const Sidebar = ({ isOpen, onClose, isSidebarPinned = false, onPinToggle }) => {
  const { user } = useSelector((state) => state.auth);
  const settings = useSelector(selectSettings);
  const logoLight = settings?.logo_light;
  const dispatch = useDispatch();
  const location = useLocation();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [logoError, setLogoError] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [departments, setDepartments] = useState([]);
  const [isMobileView, setIsMobileView] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 768
  );

  const handleLogoutConfirm = () => {
    setShowLogoutConfirm(true);
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch (error) {
      console.error('Logout API error:', error);
    } finally {
      dispatch(logout());
      window.location.href = '/login';
    }
  };

  const isSubItemActive = (subItems) => {
    return subItems?.some((subItem) =>
      location.pathname === subItem.path ||
      (subItem.subItems && isSubItemActive(subItem.subItems))
    );
  };

  const getMenuItems = () => {
    switch (user?.role) {
      case ROLES.SUPER_ADMIN:
        return [
          { isCategory: true, label: "MAIN MENU" },
          { path: "/dashboard", icon: FiHome, label: "Dashboard" },
          { path: "/notifications", icon: FiBell, label: "Notifications" },
          {
            label: "Applications",
            icon: FiFileText,
            activePrefixes: ["/applications"],
            subItems: [
              { path: "/applications", label: "All Applications" },
              {
                label: "Departments",
                path: "#",
                activePrefixes: ["/applications/department"],
                subItems: departments.map(dept => ({
                  path: `/applications/department/${dept._id}`,
                  label: dept.name
                }))
              },
              { path: "/applications/trash", label: "Trash" },
            ],
          },

          { isCategory: true, label: "MANAGEMENT" },
          { path: "/admins", icon: FiShield, label: "Admins" },
          {
            label: "Agents",
            icon: FiUsers,
            activePrefixes: ["/agents", "/agent-application", "/sub-agents"],
            subItems: [
              { path: "/agents", label: "All Agents" },
              { path: "/agent-application", label: "Agent Applications" },
              { path: "/sub-agents", label: "Manage Sub Agent" },
              { path: "/agents/staff-for-agent", label: "Staff for Agent" },
              { path: "/agents/bulk-update", label: "Update Data" },
              { path: "/agents/trash", label: "Trash" },
            ],
          },
          {
            label: "Counsellors",
            icon: FiUsers,
            activePrefixes: ["/counsellors"],
            subItems: [
              { path: "/counsellors", label: "All Counsellors" },
              { path: "/counsellors/create", label: "Add Counsellor" },
            ],
          },
          {
            label: "Event Management",
            icon: FiCalendar,
            activePrefixes: ["/events"],
            subItems: [
              { path: "/events", label: "All Events" },
              { path: "/events/trash", label: "Trash" },
            ],
          },
          {
            label: "Mail Management",
            icon: FiMail,
            activePrefixes: ["/email-scheduler", "/admin/mail-signatures", "/admin/mail-template"],
            subItems: [
              { path: "/email-scheduler", label: "Email Scheduler" },
              { path: "/admin/mail-signatures", label: "Mail Signatures" },
              { path: "/admin/mail-template", label: "University Templates" },
              {
                label: "Trash",
                path: "#",
                activePrefixes: ["/admin/mail-template/trash", "/admin/mail-signatures/trash"],
                subItems: [
                  { path: "/admin/mail-template/trash", label: "University Templates" },
                  { path: "/admin/mail-signatures/trash", label: "Mail Signatures" },
                ],
              },
            ],
          },
          {
            label: "Students",
            icon: FiUserCheck,
            activePrefixes: ["/students", "/applied-students", "/pending-students"],
            subItems: [
              { path: "/students", label: "Students List" },
              { path: "/applied-students", label: "Applied Students" },
              { path: "/pending-students", label: "Pending Students" },
              { path: "/students/student-for-agent", label: "Student for Agent" },
              { path: "/students/recruitment-change", label: "Change Recruitment Partner" },
              { path: "/students/bulk-update", label: "Update Data" },
              { path: "/students/trash", label: "Trash" },
            ],
          },
          { path: "/search-and-apply", icon: FiSearch, label: "Search & Apply" },
          {
            label: "Courses",
            icon: FiGrid,
            activePrefixes: ["/custom-programs"],
            subItems: [
              { path: "/custom-programs/universities", label: "Universities" },
              { path: "/custom-programs/programs", label: "All Programs" },
              { path: "/custom-programs/categories", label: "Categories" },
              { path: "/custom-programs/specializations", label: "Specializations" },
              {
                label: "Trash",
                path: "#",
                activePrefixes: [
                  "/custom-programs/universities/trash",
                  "/custom-programs/programs/trash",
                  "/custom-programs/categories/trash",
                  "/custom-programs/specializations/trash",
                ],
                subItems: [
                  { path: "/custom-programs/universities/trash", label: "Universities" },
                  { path: "/custom-programs/programs/trash", label: "Programs" },
                  { path: "/custom-programs/categories/trash", label: "Categories" },
                  { path: "/custom-programs/specializations/trash", label: "Specializations" },
                ],
              },
            ],
          },
          {
            label: "Brochures",
            icon: FiBook,
            activePrefixes: ["/brochure"],
            subItems: [
              { path: "/brochure/category-type", label: "Brochures List" },
              { path: "/brochure/category-type/trash", label: "Trash" },
            ],
          },
          {
            label: "Leaflets",
            icon: FiFileText,
            activePrefixes: ["/leaflets"],
            subItems: [
              { path: "/leaflets", label: "Leaflet Management" },
              { path: "/leaflets/trash", label: "Trash" },
            ],
          },
          {
            label: "Documents Templates",
            icon: FiFileText,
            activePrefixes: ["/templates/authorization-letter", "/templates/addmission-letter", "/templates/admission-letter"],
            subItems: [
              { path: "/templates/authorization-letter", label: "Authorization For Agent" },
              { path: "/templates/authorization-sub-agent-letter", label: "Authorization For Sub-Agent" },
              { path: "/templates/addmission-letter", label: "Addmission Letter" },
            ],
          },
          {
            label: "Documents",
            icon: FiFileText,
            activePrefixes: ["/documents/authorization-letter", "/documents/Admision-Letter"],
            subItems: [
              { path: "/documents/authorization-letter", label: "Authorization For Agent" },
              { path: "/documents/authorization-sub-agent-letter", label: "Authorization For Sub-Agent" },
              { path: "/documents/Admision-Letter", label: "Admission Letter" },
            ],
          },

          { isCategory: true, label: "FINANCIAL" },
          // { path: "/fee-structures", icon: FiDollarSign, label: "Fee Structure" },
          {
            label: "Commissions",
            icon: FiDollarSign,
            activePrefixes: ["/commissions"],
            subItems: [
              { path: "/commissions", label: "All Commissions" },
              { path: "/commissions/trash", label: "Trash" },
            ],
          },
          {
            label: "Payouts",
            icon: FiTrendingUp,
            activePrefixes: ["/payouts"],
            subItems: [
              { path: "/payouts/pending", label: "Pending Payout" },
              { path: "/payouts/paid", label: "Paid" },
            ],
          },

          { isCategory: true, label: "SETTINGS" },
          {
            label: "Workflow",
            icon: FiLayers,
            activePrefixes: ["/application-stages", "/application-department"],
            subItems: [
              { path: "/application-department", label: "Departments" },
              { path: "/application-stages", label: "Stages" },
            ],
          },
          { path: "/agent-sources", icon: FiUsers, label: "Agent Source" },
          {
            label: "Policies",
            icon: FiFileText,
            activePrefixes: ["/policies"],
            subItems: [
              { path: "/policies/terms", label: "Terms" },
            ],
          },
          { path: "/settings", icon: FiSettings, label: "Settings" },
          { path: "/profile", icon: FiUserCheck, label: "Profile" },
          { path: "/change-password", icon: FiLock, label: "Change Password" },
          { icon: FiLogOut, label: "Logout", onClick: handleLogoutConfirm },

          { isCategory: true, label: "SECURITY" },
          { path: "/audit-logs", icon: FiLock, label: "Audit Logs" },
          { path: "/c-requests", icon: FiMessageSquare, label: "C Requests" },
          { path: "/c-request-stages", icon: FiLayers, label: "Manage Stages" },
        ];

      case ROLES.ADMIN:
        return [
          { isCategory: true, label: "MAIN MENU" },
          { path: "/dashboard", icon: FiHome, label: "Dashboard" },
          { path: "/notifications", icon: FiBell, label: "Notifications" },
          {
            label: "Applications",
            icon: FiFileText,
            activePrefixes: ["/applications"],
            subItems: [
              { path: "/applications", label: "All Applications" },
              {
                label: "Departments",
                path: "#",
                activePrefixes: ["/applications/department"],
                subItems: departments.map(dept => ({
                  path: `/applications/department/${dept._id}`,
                  label: dept.name
                }))
              },
            ],
          },

          { isCategory: true, label: "MANAGEMENT" },
          {
            label: "Agents Management",
            icon: FiUsers,
            activePrefixes: ["/agents", "/agent-application", "/sub-agents"],
            subItems: [
              { path: "/agents", label: "All Agents" },
              { path: "/agent-application", label: "Agent Applications" },
              { path: "/sub-agents", label: "Manage Sub Agent" },
              { path: "/agents/staff-for-agent", label: "Staff for Agent" },
              { path: "/agents/bulk-update", label: "Update Data" },
            ],
          },
          {
            label: "Counsellors Management",
            icon: FiUsers,
            activePrefixes: ["/counsellors"],
            subItems: [
              { path: "/counsellors", label: "All Counsellors" },
              { path: "/counsellors/create", label: "Add Counsellor" },
            ],
          },
          { path: "/events", icon: FiCalendar, label: "Event Management" },
          {
            label: "Mail Management",
            icon: FiMail,
            activePrefixes: ["/email-scheduler", "/admin/mail-signatures", "/admin/mail-template"],
            subItems: [
              { path: "/email-scheduler", label: "Email Scheduler" },
              { path: "/admin/mail-signatures", label: "Mail Signatures" },
              { path: "/admin/mail-template", label: "University Templates" },
            ],
          },
          {
            label: "Student Applications",
            icon: FiUserCheck,
            activePrefixes: ["/students", "/applied-students", "/pending-students"],
            subItems: [
              { path: "/students", label: "Students List" },
              { path: "/applied-students", label: "Applied Students" },
              { path: "/pending-students", label: "Pending Students" },
              { path: "/students/student-for-agent", label: "Student for Agent" },
              { path: "/students/recruitment-change", label: "Change Recruitment Partner" },
              { path: "/students/bulk-update", label: "Update Data" },
            ],
          },
          { path: "/search-and-apply", icon: FiSearch, label: "Search & Apply" },
          {
            label: "Program Management",
            icon: FiGrid,
            activePrefixes: ["/custom-programs"],
            subItems: [
              { path: "/custom-programs/universities", label: "Universities" },
              { path: "/custom-programs/categories", label: "Course Categories" },
              { path: "/custom-programs/specializations", label: "Course Specializations" },
              { path: "/custom-programs/programs", label: "All Programs" },
            ],
          },
          {
            label: "Brochure Management",
            icon: FiBook,
            activePrefixes: ["/brochure"],
            subItems: [
              { path: "/brochure/category-type", label: "Brochures List" },
            ],
          },
          {
            label: "Leaflet Management",
            icon: FiFileText,
            activePrefixes: ["/leaflets"],
            subItems: [
              { path: "/leaflets", label: "Leaflets List" },
            ],
          },
          {
            label: "Documents Templates",
            icon: FiFileText,
            activePrefixes: ["/templates/authorization-letter", "/templates/addmission-letter", "/templates/admission-letter"],
            subItems: [
              { path: "/templates/authorization-letter", label: "Authorization For Agent" },
              { path: "/templates/authorization-sub-agent-letter", label: "Authorization For Sub-Agent" },
              { path: "/templates/addmission-letter", label: "Addmission Letter" },
            ],
          },
          {
            label: "Documents",
            icon: FiFileText,
            activePrefixes: ["/documents/authorization-letter", "/documents/Admision-Letter"],
            subItems: [
              { path: "/documents/authorization-letter", label: "Authorization For Agent" },
              { path: "/documents/authorization-sub-agent-letter", label: "Authorization For Sub-Agent" },
              { path: "/documents/Admision-Letter", label: "Admission Letter" },
            ],
          },

          { isCategory: true, label: "FINANCIAL" },
          // { path: "/fee-structures", icon: FiDollarSign, label: "Fee Structure" },
          { path: "/commissions", icon: FiDollarSign, label: "Commissions" },
          {
            label: "Payout",
            icon: FiTrendingUp,
            activePrefixes: ["/payouts"],
            subItems: [
              { path: "/payouts/pending", label: "Pending Payout" },
              { path: "/payouts/paid", label: "Paid" },
            ],
          },

          { isCategory: true, label: "SETTINGS" },
          {
            label: "Workflow",
            icon: FiLayers,
            activePrefixes: ["/application-stages", "/application-department"],
            subItems: [
              { path: "/application-department", label: "Departments" },
              { path: "/application-stages", label: "Stages" },
            ],
          },
          { path: "/agent-sources", icon: FiUsers, label: "Agent Source" },
          // { path: "/roles-permissions", icon: FiShield, label: "Roles & Permissions" },
          {
            label: "Policies",
            icon: FiFileText,
            activePrefixes: ["/policies"],
            subItems: [
              { path: "/policies/terms", label: "Terms" },
            ],
          },
          { path: "/settings", icon: FiSettings, label: "Settings" },
          { path: "/profile", icon: FiUserCheck, label: "Profile" },
          { path: "/change-password", icon: FiLock, label: "Change Password" },
          { icon: FiLogOut, label: "Logout", onClick: handleLogoutConfirm },
          // C Requests for Admin
          { isCategory: true, label: "REQUESTS" },
          { path: "/c-requests", icon: FiMessageSquare, label: "C Requests" },
          { path: "/c-request-stages", icon: FiLayers, label: "Manage Stages" },
        ];

      case ROLES.AGENT:
        return [
          { isCategory: true, label: "MAIN MENU" },
          { path: "/dashboard", icon: FiHome, label: "Dashboard" },
          { path: "/notifications", icon: FiBell, label: "Notifications" },
          { path: "/students", icon: FiUserCheck, label: "My Students" },
          {
            label: "Student Applications",
            icon: FiFileText,
            activePrefixes: ["/applied-students", "/pending-students"],
            subItems: [
              { path: "/applied-students", label: "Applied Students" },
              { path: "/pending-students", label: "Pending Students" },
            ],
          },
          { path: "/applications", icon: FiFileText, label: "Applications" },
          { path: "/agent/events-and-webinar", icon: FiCalendar, label: "Event and Webinar" },
          { path: "/search-and-apply", icon: FiSearch, label: "Search & Apply" },

          { isCategory: true, label: "FINANCIAL" },
          { path: "/agent/commissions", icon: FiDollarSign, label: "Commissions" },
          {
            label: "Payout",
            icon: FiTrendingUp,
            activePrefixes: ["/payouts"],
            subItems: [
              { path: "/payouts/pending", label: "Pending Payout" },
              { path: "/payouts/paid", label: "Paid" },
            ],
          },

          { isCategory: true, label: "RESOURCES" },
          // { path: "/agent/fee-structures", icon: FiDollarSign, label: "Fee Structure" },
          { path: "/agent/brochures", icon: FiBookOpen, label: "Brochure Details" },
          { path: "/agent/my-documents", icon: FiFileText, label: "My Documents" },
          { path: "/agent/team", icon: FiUsers, label: "My Team" },
          { path: "/agent/requests", icon: FiMessageSquare, label: "Requests" },

          { isCategory: true, label: "SETTINGS" },
          { path: "/profile", icon: FiUserCheck, label: "Profile" },
          { path: "/change-password", icon: FiLock, label: "Change Password" },
          { icon: FiLogOut, label: "Logout", onClick: handleLogoutConfirm },
        ];

      case ROLES.AGENT_STAFF:
        return [
          { isCategory: true, label: "MAIN MENU" },
          { path: "/dashboard", icon: FiHome, label: "Dashboard" },
          { path: "/notifications", icon: FiBell, label: "Notifications" },
          { path: "/students", icon: FiUserCheck, label: "Students" },
          {
            label: "Student Applications",
            icon: FiFileText,
            activePrefixes: ["/applied-students", "/pending-students"],
            subItems: [
              { path: "/applied-students", label: "Applied Students" },
              { path: "/pending-students", label: "Pending Students" },
            ],
          },
          { path: "/applications", icon: FiFileText, label: "Applications" },
          { path: "/agent/events-and-webinar", icon: FiCalendar, label: "Event and Webinar" },
          { path: "/search-and-apply", icon: FiSearch, label: "Search & Apply" },

          { isCategory: true, label: "FINANCIAL" },
          { path: "/agent/commissions", icon: FiDollarSign, label: "Commissions" },

          { isCategory: true, label: "RESOURCES" },
          // { path: "/agent/fee-structures", icon: FiDollarSign, label: "Fee Structure" },
          { path: "/agent/brochures", icon: FiBookOpen, label: "Brochure Details" },
          { path: "/my-authorization-letter", icon: FiFileText, label: "Authorization Letter" },
          { path: "/agent/requests", icon: FiMessageSquare, label: "Requests" },

          { isCategory: true, label: "SETTINGS" },
          { path: "/profile", icon: FiUserCheck, label: "Profile" },
          { path: "/change-password", icon: FiLock, label: "Change Password" },
          { icon: FiLogOut, label: "Logout", onClick: handleLogoutConfirm },
        ];

      case ROLES.COUNSELLOR:
        return [
          { isCategory: true, label: "MAIN MENU" },
          { path: "/dashboard", icon: FiHome, label: "Dashboard" },
          { path: "/notifications", icon: FiBell, label: "Notifications" },
          {
            label: "Applications",
            icon: FiFileText,
            activePrefixes: ["/applications"],
            subItems: [
              { path: "/applications", label: "All Applications" },
              {
                label: "Departments",
                path: "#",
                activePrefixes: ["/applications/department"],
                subItems: departments.map(dept => ({
                  path: `/applications/department/${dept._id}`,
                  label: dept.name
                }))
              },
            ],
          },
          {
            label: "Students",
            icon: FiUsers,
            activePrefixes: ["/students"],
            subItems: [
                { path: "/students?mine=true", label: "My Students" },
                { path: "/students/agent-student-list", label: "Agent Student List" },
                { path: "/students/student-for-agent", label: "Student for Agent" },
                { path: "/students/recruitment-change", label: "Change Recruitment Partner" },
            ],
          },
          {
            label: "Student Applications",
            icon: FiFileText,
            activePrefixes: ["/applied-students", "/pending-students"],
            subItems: [
                { path: "/applied-students", label: "Applied Students" },
                { path: "/pending-students", label: "Pending Students" },
              ],
          },
          {
            label: "Agents",
            icon: FiUserCheck,
            activePrefixes: ["/agents", "/agents/staff-for-agent", "/sub-agents"],
            subItems: [
              { path: "/agents", label: "Agents" },
              { path: "/agents/staff-for-agent", label: "Staff for Agent" },
              { path: "/sub-agents", label: "Manage Sub Agent Data" },
            ],
          },
          { path: "/search-and-apply", icon: FiSearch, label: "Search & Apply" },

          { isCategory: true, label: "RESOURCES" },
          // { path: "/agent/fee-structures", icon: FiDollarSign, label: "Fee Structure" },
          { path: "/agent/brochures", icon: FiBookOpen, label: "Brochure Details" },
          { path: "/counsellor/requests", icon: FiMessageSquare, label: "Agent Requests" },

          { isCategory: true, label: "SETTINGS" },
          { path: "/profile", icon: FiUserCheck, label: "Profile" },
          { path: "/change-password", icon: FiLock, label: "Change Password" },
          { icon: FiLogOut, label: "Logout", onClick: handleLogoutConfirm },
        ];

      case ROLES.STUDENT:
        return [
          { isCategory: true, label: "MAIN MENU" },
          { path: "/dashboard", icon: FiHome, label: "Dashboard" },
          { path: "/my-applications", icon: FiFileText, label: "My Applications" },
          { path: "/events-and-webinar", icon: FiCalendar, label: "Event and Webinar" },
          { path: "/search-and-apply", icon: FiSearch, label: "Search & Apply" },

          { isCategory: true, label: "SETTINGS" },
          { path: "/profile", icon: FiUserCheck, label: "Profile" },
          { path: "/change-password", icon: FiLock, label: "Change Password" },
          { icon: FiLogOut, label: "Logout", onClick: handleLogoutConfirm },
        ];

      default:
        return [];
    }
  };

  const menuItems = getMenuItems();

  useEffect(() => {
    const fetchDepartments = async () => {
      const canViewApplicationDepartments =
        user?.role === ROLES.SUPER_ADMIN ||
        user?.role === ROLES.ADMIN ||
        user?.role === ROLES.COUNSELLOR;
      if (!canViewApplicationDepartments) return;

      try {
        const res = await departmentService.getAllDepartments();
        if (res.success) {
          setDepartments(res.data || []);
        }
      } catch (error) {
        console.error("Error fetching departments for sidebar:", error);
      }
    };

    if (user?.role) {
      fetchDepartments();
    }
  }, [user?.role]);

  // isExpanded is true when either pinned OR hovered
  const isExpanded = isSidebarPinned || isHovered;
  const shouldShowExpandedSidebar = isMobileView || isExpanded;

  useEffect(() => {
    const handleResize = () => {
      setIsMobileView(window.innerWidth < 768);
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    const isPrefixActive = (prefixes = []) =>
      prefixes.some(
        (p) =>
          location.pathname === p ||
          (location.pathname.startsWith(p + "/") && p !== "/")
      );

    for (const item of menuItems) {
      if (!item?.subItems) continue;

      const isTopLevelActive =
        isSubItemActive(item.subItems) || isPrefixActive(item.activePrefixes || []);

      if (!isTopLevelActive) continue;

      const activeNested = item.subItems.find(
        (subItem) =>
          subItem?.subItems &&
          (isSubItemActive(subItem.subItems) ||
            isPrefixActive(subItem.activePrefixes || []))
      );

      if (activeNested) {
        setOpenDropdown(`${item.label}-${activeNested.label}`);
      } else {
        setOpenDropdown(item.label);
      }
      return;
    }
  }, [location.pathname, departments, user?.role]);
  /* eslint-enable react-hooks/exhaustive-deps */

  const toggleDropdown = (label) => {
    setOpenDropdown(prev => prev === label ? null : label);
  };


  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-gray-900 bg-opacity-30 z-20 md:hidden backdrop-blur-sm transition-opacity"
          onClick={onClose}
        ></div>
      )}

      {/* Sidebar */}
      <aside
        onMouseEnter={() => !isMobileView && !isSidebarPinned && setIsHovered(true)}
        onMouseLeave={() => {
          if (!isSidebarPinned) setIsHovered(false);
        }}
        style={{ boxShadow: '1px 0px 3px rgba(0,0,0,0.04)' }}
        className={`
          fixed top-0 left-0 h-screen bg-sidebar-bg text-sidebar-text border-r border-sidebar-border transform transition-all duration-300 ease-in-out z-[60]
          flex flex-col overflow-hidden
          w-72
          ${isOpen ? "translate-x-0" : "-translate-x-full"}
          md:translate-x-0
          ${shouldShowExpandedSidebar ? "md:w-72" : "md:w-20"}
        `}
      >
        {/* Logo */}
        <div className="h-20 flex items-center px-4 border-b border-sidebar-border shrink-0 overflow-hidden justify-center relative bg-white">
          {/* Expanded Logo/Text - Crossfade */}
          <div className={`transition-all duration-300 flex items-center justify-center ${shouldShowExpandedSidebar ? 'opacity-100' : 'opacity-0 invisible scale-95'}`}>
            {logoLight && !logoError ? (
              <img
                src={logoLight}
                alt="Logo"
                className="max-h-12 w-auto object-contain"
                onError={() => setLogoError(true)}
              />
            ) : (
              <div className="flex items-center space-x-3 px-4">
                <h1
                  style={{ color: '#111827' }}
                  className="text-xl font-black tracking-tight uppercase whitespace-nowrap"
                >
                  {settings?.platform_name}
                </h1>
              </div>
            )}
          </div>

          {/* Collapsed Letter Avatar - Crossfade */}
          <div className={`absolute inset-0 flex items-center justify-center transition-all duration-300 ${!shouldShowExpandedSidebar ? 'opacity-100 scale-100' : 'opacity-0 invisible scale-75'}`}>
            <div className="h-10 w-10 rounded-xl bg-gray-50 flex items-center justify-center border border-gray-200 shadow-inner">
              <span className="text-xl font-black text-emerald-600">
                {settings?.platform_name?.charAt(0).toUpperCase() || 'B'}
              </span>
            </div>
          </div>

          {/* Pin button — absolute to prevent layout shift */}
          <button
            onClick={() => onPinToggle && onPinToggle(!isSidebarPinned)}
            className={`absolute right-4 p-1.5 rounded-lg text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 transition-all duration-300 ${shouldShowExpandedSidebar && !isMobileView ? 'opacity-100' : 'opacity-0 invisible'}`}
            title={isSidebarPinned ? 'Unpin sidebar' : 'Pin sidebar open'}
          >
            {isSidebarPinned ? <TbPinnedFilled size={18} /> : <TbPinned size={18} />}
          </button>
        </div>

        {/* Navigation - Fixed height with scroll */}
        <nav className="flex-1 px-4 py-6 overflow-y-auto custom-scrollbar">
          <ul className="space-y-1">
            {menuItems.map((item, idx) => (
              <li key={item.label || idx}>
                {item.isCategory ? (
                  <div className={`mt-8 mb-3 px-4 transition-all duration-300 ${!shouldShowExpandedSidebar ? 'opacity-0 h-0 overflow-hidden' : 'opacity-100'}`}>
                    <span className="text-[12px] font-black uppercase tracking-[0.2em] text-gray-400">
                      {item.label}
                    </span>
                  </div>
                ) : item.subItems ? (
                  <div className="mb-1">
                    <button
                      onClick={() => toggleDropdown(item.label)}
                      className={`
                        w-full flex items-center px-4 py-3 rounded-xl transition-all duration-200 group
                        ${!shouldShowExpandedSidebar ? 'md:justify-center' : 'justify-between'}
                        ${(isSubItemActive(item.subItems) || (item.activePrefixes && item.activePrefixes.some(p => location.pathname === p || (location.pathname.startsWith(p + '/') && p !== '/'))))
                          ? "bg-sidebar-active-bg text-sidebar-active-text font-bold"
                          : (openDropdown === item.label || openDropdown?.startsWith(item.label + '-'))
                            ? "bg-sidebar-hover-bg text-sidebar-hover-text font-semibold"
                            : "text-sidebar-text hover:bg-sidebar-hover-bg hover:text-sidebar-hover-text font-medium"
                        }
                      `}
                    >
                      <div className="flex items-center">
                        <div className={`w-5 h-5 flex items-center justify-center shrink-0 ${shouldShowExpandedSidebar ? 'mr-3' : 'md:mr-0'}`}>
                          <item.icon size={22} className={`transition-all duration-300 group-hover:scale-110 ${(isSubItemActive(item.subItems) || (item.activePrefixes && item.activePrefixes.some(p => location.pathname === p || (location.pathname.startsWith(p + '/') && p !== '/')))) ? 'text-sidebar-active-icon' : 'text-sidebar-icon group-hover:text-sidebar-hover-icon'}`} />
                        </div>
                        <span className={`text-[15.5px] tracking-tight transition-all duration-300 whitespace-nowrap ${!shouldShowExpandedSidebar ? 'md:opacity-0 md:w-0 md:overflow-hidden' : 'opacity-100'}`}>
                          {item.label}
                        </span>
                      </div>

                      {shouldShowExpandedSidebar && (
                        <div className="flex items-center gap-2">
                          {item.badge && (
                            <span className="bg-red-500 text-[10px] text-white font-bold px-1.5 py-0.5 rounded-md leading-none">
                              {item.badge}
                            </span>
                          )}
                          <div className={`transition-transform duration-300 ${(openDropdown === item.label || openDropdown?.startsWith(item.label + '-')) ? 'rotate-0' : '-rotate-90 opacity-40'}`}>
                            <FiChevronDown size={16} />
                          </div>
                        </div>
                      )}
                    </button>
                    {(openDropdown === item.label || openDropdown?.startsWith(item.label + '-')) && shouldShowExpandedSidebar && (
                      <ul className="mt-1 space-y-1">
                        {item.subItems.map((subItem, index) => (
                          <li key={`${subItem.label}-${index}`} className="relative pl-6">
                            {subItem.subItems ? (
                              <div className="mb-0.5">
                                <button
                                  onClick={() => toggleDropdown(`${item.label}-${subItem.label}`)}
                                  className={`
                                    w-full flex items-center justify-between px-4 py-2.5 text-[14px] rounded-lg transition-all duration-200
                                    ${(isSubItemActive(subItem.subItems) || (subItem.activePrefixes && subItem.activePrefixes.some(p => location.pathname === p || (location.pathname.startsWith(p + '/') && p !== '/'))))
                                      ? "text-sidebar-active-text font-bold"
                                      : "text-sidebar-text hover:text-sidebar-hover-text hover:bg-sidebar-hover-bg"
                                    }
                                  `}
                                >
                                  <span className="truncate">{subItem.label}</span>
                                  <div className={`transition-transform duration-300 ${openDropdown === `${item.label}-${subItem.label}` ? 'rotate-180' : ''}`}>
                                    <FiChevronDown size={12} className="opacity-40" />
                                  </div>
                                </button>
                                {openDropdown === `${item.label}-${subItem.label}` && (
                                  <ul className="mt-0.5 pl-4 space-y-0.5 border-l border-sidebar-border ml-2">
                                    {subItem.subItems.map((nestedItem, nIdx) => (
                                      <li key={nIdx}>
                                        <NavLink
                                          to={nestedItem.path}
                                          className={({ isActive }) =>
                                            `flex items-center px-4 py-1.5 text-[12px] rounded-lg transition-all duration-200 ${isActive
                                              ? "text-sidebar-active-text font-bold bg-sidebar-active-bg/30"
                                              : "text-sidebar-text hover:text-sidebar-hover-text hover:bg-sidebar-hover-bg"
                                            }`
                                          }
                                        >
                                          {nestedItem.label}
                                        </NavLink>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            ) : (
                              <NavLink
                                to={subItem.path}
                                className={({ isActive }) =>
                                  `flex items-center px-4 py-2.5 text-[14px] rounded-lg transition-all duration-200 ${isActive || (subItem.path !== '/' && location.pathname === subItem.path)
                                    ? "text-sidebar-active-text font-bold bg-sidebar-active-bg/30"
                                    : "text-sidebar-text hover:text-sidebar-hover-text hover:bg-sidebar-hover-bg"
                                  }`
                                }
                                onClick={() => isMobileView && onClose()}
                              >
                                <div className="absolute left-2 w-1.5 h-1.5 rounded-full border border-current opacity-30" />
                                <span className="truncate">{subItem.label}</span>
                              </NavLink>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : item.onClick ? (
                  <button
                    onClick={() => {
                      item.onClick();
                      isMobileView && onClose();
                    }}
                    className={`w-full flex items-center px-4 py-3 rounded-xl transition-all duration-200 text-sidebar-text hover:bg-sidebar-hover-bg hover:text-sidebar-hover-text font-medium group ${!shouldShowExpandedSidebar ? 'md:justify-center' : ''}`}
                  >
                    <div className={`w-5 h-5 flex items-center justify-center shrink-0 ${shouldShowExpandedSidebar ? 'mr-3' : 'md:mr-0'}`}>
                      <item.icon size={22} className="text-sidebar-icon group-hover:text-sidebar-hover-icon transition-all duration-300 group-hover:scale-110" />
                    </div>
                    <span className={`text-[15.5px] tracking-tight transition-all duration-300 whitespace-nowrap ${!shouldShowExpandedSidebar ? 'md:opacity-0 md:w-0 md:overflow-hidden' : 'opacity-100'}`}>
                      {item.label}
                    </span>
                  </button>
                ) : (
                  <NavLink
                    to={item.path}
                    className={({ isActive }) =>
                      `flex items-center px-4 py-3 rounded-xl transition-all duration-200 group ${!shouldShowExpandedSidebar ? 'md:justify-center' : ''} ${isActive
                        ? "bg-sidebar-active-bg text-sidebar-active-text font-bold shadow-sm"
                        : "text-sidebar-text hover:bg-sidebar-hover-bg hover:text-sidebar-hover-text font-medium"
                      }`
                    }
                    onClick={() => isMobileView && onClose()}
                  >
                    {({ isActive }) => (
                      <>
                        <div className="flex items-center flex-1">
                          <div className={`w-5 h-5 flex items-center justify-center shrink-0 ${shouldShowExpandedSidebar ? 'mr-3' : 'md:mr-0'}`}>
                            <item.icon size={22} className={`transition-all duration-300 group-hover:scale-110 ${isActive ? 'text-sidebar-active-icon' : 'text-sidebar-icon group-hover:text-sidebar-hover-icon'}`} />
                          </div>
                          <span className={`text-[15.5px] tracking-tight transition-all duration-300 whitespace-nowrap ${!shouldShowExpandedSidebar ? 'md:opacity-0 md:w-0 md:overflow-hidden' : 'opacity-100'}`}>
                            {item.label}
                          </span>
                        </div>
                        {shouldShowExpandedSidebar && item.badge && (
                          <span className="bg-red-500 text-[10px] text-white font-bold px-1.5 py-0.5 rounded-md leading-none">
                            {item.badge}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                )}
              </li>
            ))}
          </ul>
        </nav>

        {/* User info */}
        <div className="p-4 border-t border-sidebar-border bg-sidebar-bg overflow-hidden">
          <div className="flex items-center">
            <div className="h-12 w-12 rounded-2xl bg-sidebar-hover-bg flex items-center justify-center border border-sidebar-border shadow-inner shrink-0">
              <span className="text-lg font-black text-sidebar-hover-text">
                {user?.name?.charAt(0).toUpperCase() || user?.email?.charAt(0).toUpperCase() || user?.role?.charAt(0) || 'U'}
              </span>
            </div>
            <div className={`flex-1 min-w-0 transition-all duration-300 ${!shouldShowExpandedSidebar ? 'md:opacity-0 md:w-0 md:overflow-hidden' : 'opacity-100 ml-4'}`}>
              <p className="text-base font-bold text-sidebar-hover-text truncate">{user?.name || user?.email || 'User'}</p>
              <p className="text-[11px] uppercase font-black tracking-widest text-sidebar-sub-text truncate">
                {user?.role?.replace("_", " ")}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Logout Confirmation AlertDialog */}
      <AlertDialog open={showLogoutConfirm} onOpenChange={setShowLogoutConfirm}>
        <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-black text-gray-900">Confirm Logout</AlertDialogTitle>
            <AlertDialogDescription className="text-gray-600">
              Are you sure you want to end your session? You'll need credentials to return.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2">
            <AlertDialogCancel className="rounded-xl border-2 px-6">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleLogout}
              className="bg-red-600 hover:bg-red-700 rounded-xl px-6 font-bold shadow-lg shadow-red-100"
            >
              Logout
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default Sidebar;
