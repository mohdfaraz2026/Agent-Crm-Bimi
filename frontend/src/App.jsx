import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Provider } from "react-redux";
import store from "./store";
import ProtectedRoute from "./components/route/ProtectedRoute";
import DashboardLayout from "./components/layout/DashboardLayout";
import { ROLES } from "./utils/constants";
import { ToastProvider, useToast } from "./components/ui/toast";

// Auth Pages
import Login from "./pages/auth/Login";
import RegisterAgent from "./pages/auth/RegisterAgent";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import SetupPassword from "./pages/auth/SetupPassword";
import VerifyOTP from "./pages/auth/VerifyOTP";
import RoleSelection from "./pages/auth/RoleSelection";
import StudentSetupPassword from "./pages/auth/student/StudentSetupPassword";
import StudentForgotPassword from "./pages/auth/student/StudentForgotPassword";
import StudentVerifyOTP from "./pages/auth/student/StudentVerifyOTP";
import StudentResetPassword from "./pages/auth/student/StudentResetPassword";
import PartnerApplicationForm from "./pages/public/PartnerApplicationForm";
import ApplicationStatus from "./pages/public/ApplicationStatus";
import AgentRegistrationSuccess from './pages/public/AgentRegistrationSuccess';
import AcceptStaffInvitation from "./pages/auth/AcceptStaffInvitation";
import Terms from "./pages/public/Terms";

// Dashboard Pages
import Dashboard from "./pages/Dashboard";
import AdminDashboard from "./pages/dashboard/AdminDashboard";
import AgentDashboard from "./pages/dashboard/AgentDashboard";
import StudentDashboard from "./pages/dashboard/StudentDashboard";
import StudentApplications from "./pages/dashboard/StudentApplications"; // New import
import RoleBasedProfile from "./pages/RoleBasedProfile";
import ChangePassword from "./pages/auth/ChangePassword";

// Admin Pages
import AdminList from "./pages/admins/AdminList";
import AdminDetailView from "./pages/admins/AdminDetailView";
import StaffList from "./pages/admin/StaffList";
import StaffForm from "./pages/admin/StaffForm";
import RolesList from "./pages/admin/RolesList";
import RoleForm from "./pages/admin/RoleForm";
import StagesManagement from "./pages/application-stages/StagesManagement";
import DepartmentManagement from "./pages/application-stages/DepartmentManagement";
import AgentSourceManagement from "./pages/application-stages/AgentSourceManagement";
import AdminEmailSender from "./pages/email-scheduler/AdminEmailSender";
import UniversityTemplates from "./pages/mail/UniversityTemplates";
import AuthorizationLetterTemplate from "./pages/admin/AuthorizationLetterTemplate";
import SubAgentAuthorizationLetterTemplate from "./pages/admin/SubAgentAuthorizationLetterTemplate";
import AddmissionLetterTemplate from "./pages/admin/AddmissionLetterTemplate";
import AuthorizationLetterPreview from "./pages/admin/AuthorizationLetterPreview";

// Agent Pages
import AgentList from "./pages/agents/AgentList";
import BulkUploadHistory from "./pages/agents/BulkUploadHistory";

import AgentDetailView from "./pages/agents/AgentDetailView";
import Settings from './pages/admin/Settings';
import MailSignatures from './pages/admin/MailSignatures';
import PendingAgents from "./pages/agents/PendingAgents";
import AdminCreateAgent from "./pages/agents/AdminCreateAgent";
import AgentDataUpdate from "./pages/agents/AgentDataUpdate";
import StaffForAgentForm from "./pages/agents/StaffForAgentForm";
import SubAgentList from "./pages/agents/SubAgentList";
import AgentBrochures from "./pages/agent/AgentBrochures";
import AgentStaffList from "./pages/agent/AgentStaffList";
import AgentFeeUniversities from "./pages/agent/AgentFeeUniversities";
import AgentFeeStructureView from "./pages/agent/AgentFeeStructureView";
import AgentMyEvents from "./pages/agent/MyEvents";
import CounsellorList from "./pages/counsellors/CounsellorList";
import CounsellorDetailView from "./pages/counsellors/CounsellorDetailView";
import AdminCreateCounsellor from "./pages/counsellors/AdminCreateCounsellor";
import CounsellorAssignment from "./pages/counsellors/CounsellorAssignment";

// University Pages
import UniversityList from "./pages/universities/UniversityList";
import UniversityForm from "./pages/universities/UniversityForm";
import UniversityDetails from "./pages/universities/UniversityDetails";

// Course Pages
import CourseList from "./pages/courses/CourseList";
import CourseForm from "./pages/courses/CourseForm";
import CourseDetails from "./pages/courses/CourseDetails";

// Student Pages
import StudentList from "./pages/students/StudentList";
import CreateStudent from "./pages/students/CreateStudent";
import StudentForm from "./pages/students/StudentForm";
import StudentForAgentForm from "./pages/students/StudentForAgentForm";
import StudentDetails from "./pages/students/StudentDetails";
import StudentMyEvents from "./pages/students/MyEvents";
import StudentDataUpdate from "./pages/students/StudentDataUpdate";
import StudentRecruitmentChange from "./pages/students/StudentRecruitmentChange";
import StudentPaymentManage from "./pages/students/StudentPaymentManage";
// Public Pages
import StudentTestForm from "./pages/students/StudentTestForm";
import PublicStudentRegistration from "./pages/public/PublicStudentRegistration";
import RegistrationSuccess from "./pages/public/RegistrationSuccess";
import TeamRegistration from "./pages/public/TeamRegistration";

// Guards
import RequireReferral from "./components/guards/RequireReferral";

// Application Pages
import ApplicationList from "./pages/applications/ApplicationList";
import ApplicationForm from "./pages/applications/ApplicationForm";
import AppliedStudents from "./pages/applications/AppliedStudents";
import PendingStudents from "./pages/applications/PendingStudents";

import StudentApplicationsList from "./pages/applications/StudentApplicationsList";
import ApplicationDetail from "./pages/applications/ApplicationDetail";
import AllApplicationsList from "./pages/applications/AllApplicationsList";

// Commission Pages
import CommissionList from "./pages/commissions/CommissionList";
import CommissionForm from "./pages/commissions/CommissionForm";
import FeeStructures from "./pages/FeeStructures";
import FeeStructureCreate from "./pages/FeeStructureCreate";
import FeeStructureManage from "./pages/FeeStructureManage";
import AgentCommissions from "./pages/agent/AgentCommissions";

// Payout Pages
import PendingPayout from "./pages/payouts/PendingPayout";
import PaidPayout from "./pages/payouts/PaidPayout";
import EventList from "./pages/events/EventList";
import CreateEvent from "./pages/events/CreateEvent";

// Audit Log Pages
import AuditLogList from "./pages/audit-logs/AuditLogList";

// Brochure Pages
import BrochureCategoryType from "./pages/brochure/BrochureCategoryType";
import BrochureUniversityDetail from "./pages/brochure/BrochureUniversityDetail";
import LeafLetType from "./pages/leaflet/LeafLetType";
import LeafletDetails from "./pages/leaflet/LeafletDetails";
import CustomUniversities from "./pages/custom-programs/CustomUniversities";
import CustomCategories from "./pages/custom-programs/CustomCategories";
import CustomSpecializations from "./pages/custom-programs/CustomSpecializations";
import CustomPrograms from "./pages/custom-programs/CustomPrograms";
import AdminTerms from "./pages/admin/policies/AdminTerms";


// Search & Apply
import SearchAndApply from "./pages/SearchAndApply";

// Other Pages
import Profile from "./pages/Profile";
import Unauthorized from "./pages/Unauthorized";
import NotFound from "./pages/NotFound";

import { useDispatch, useSelector } from "react-redux";
import { fetchSettings, selectSettings } from "./store/slices/settingsSlice";
import { useEffect } from "react";


// Admin Documents
import AuthorizationLetters from "./pages/admin/documents/AuthorizationLetters";
import IssueAuthorizationPage from "./pages/admin/documents/IssueAuthorizationPage";
import AdmissionLetters from "./pages/admin/documents/AdmissionLetters";
import SubAgentAuthorizationLetters from "./pages/admin/documents/SubAgentAuthorizationLetters";
import IssueAdmissionLetterPage from "./pages/admin/documents/IssueAdmissionLetterPage";
import IssueSubAgentAuthorizationPage from "./pages/admin/documents/IssueSubAgentAuthorizationPage";
import MyDocuments from "./pages/agent/MyDocuments";
import AgentRequests from "./pages/agent/AgentRequests";
import CounsellorRequests from "./pages/counsellors/CounsellorRequests";
import AllCRequests from "./pages/admin/AllCRequests";
import CRequestStages from "./pages/admin/CRequestStages";
import MyAuthorizationLetter from "./pages/agent/MyAuthorizationLetter";
import NotificationsPage from "./pages/notifications/NotificationsPage";

const NetworkErrorManager = () => {
  const toast = useToast();
  const lastErrorToastRef = React.useRef(0);
  const lastStatusRef = React.useRef(navigator.onLine ? 'online' : 'offline');
  const lastNotifyTimeRef = React.useRef(0);

  useEffect(() => {
    // 1. Handle Axios/API Network Errors
    const handleApiError = (event) => {
      const now = Date.now();
      // Debounce: Only show one network error every 10 seconds
      if (now - lastErrorToastRef.current < 10000) return;

      const { message } = event.detail || {};
      toast.error(message || 'Server Connection Failed. Please try again later.');
      lastErrorToastRef.current = now;
    };

    // 2. Handle Browser Online/Offline Status with throttling
    const notifyStatus = (status, type, message) => {
      const now = Date.now();

      // Notify if status changes OR if 10 seconds passed since last notification of same status
      if (status !== lastStatusRef.current || (now - lastNotifyTimeRef.current >= 10000)) {
        if (type === 'success') toast.success(message, 4000);
        else toast.warning(message, 6000);

        lastStatusRef.current = status;
        lastNotifyTimeRef.current = now;
      }
    };

    const handleOnline = () => {
      notifyStatus('online', 'success', 'Back online! Connection restored.');
    };

    const handleOffline = () => {
      notifyStatus('offline', 'warning', 'You are currently offline. Some features may not work.');
    };

    window.addEventListener('app:network-error', handleApiError);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('app:network-error', handleApiError);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [toast]);

  return null; // Side-effect only component
};

function AppContent() {
  const dispatch = useDispatch();
  const settings = useSelector(selectSettings);

  useEffect(() => {
    dispatch(fetchSettings());
  }, [dispatch]);

  // Apply dynamic theme colors from settings
  useEffect(() => {
    if (settings?.theme_body_bg) {
      document.documentElement.style.setProperty('--color-body-bg', settings.theme_body_bg);
    }
    if (settings?.theme_sidebar_bg) {
      document.documentElement.style.setProperty('--color-sidebar-bg', settings.theme_sidebar_bg);
    }
    if (settings?.theme_sidebar_text) {
      document.documentElement.style.setProperty('--color-sidebar-text', settings.theme_sidebar_text);
      document.documentElement.style.setProperty('--color-sidebar-icon', settings.theme_sidebar_text); // Sync icon to text
    }
    if (settings?.theme_sidebar_active_bg) {
      document.documentElement.style.setProperty('--color-sidebar-active-bg', settings.theme_sidebar_active_bg);
    }
    if (settings?.theme_sidebar_hover_bg) {
      document.documentElement.style.setProperty('--color-sidebar-hover-bg', settings.theme_sidebar_hover_bg);
      document.documentElement.style.setProperty('--color-sidebar-sub-hover-bg', settings.theme_sidebar_hover_bg);
    }
    if (settings?.theme_sidebar_sub_active_bg) {
      document.documentElement.style.setProperty('--color-sidebar-sub-active-bg', settings.theme_sidebar_sub_active_bg);
    }
    if (settings?.theme_sidebar_hover_text) {
      document.documentElement.style.setProperty('--color-sidebar-hover-text', settings.theme_sidebar_hover_text);
      document.documentElement.style.setProperty('--color-sidebar-hover-icon', settings.theme_sidebar_hover_text);
    }
    if (settings?.theme_sidebar_active_text) {
      document.documentElement.style.setProperty('--color-sidebar-active-text', settings.theme_sidebar_active_text);
      document.documentElement.style.setProperty('--color-sidebar-active-icon', settings.theme_sidebar_active_text);
      document.documentElement.style.setProperty('--color-sidebar-sub-active-text', settings.theme_sidebar_active_text);
    }
  }, [
    settings?.theme_body_bg,
    settings?.theme_sidebar_bg,
    settings?.theme_sidebar_text,
    settings?.theme_sidebar_active_bg,
    settings?.theme_sidebar_hover_bg,
    settings?.theme_sidebar_sub_active_bg,
    settings?.theme_sidebar_hover_text,
    settings?.theme_sidebar_active_text
  ]);

  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/" element={<RoleSelection />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register/agent" element={<RegisterAgent />} />
      <Route path="/agent-register" element={<PartnerApplicationForm />} />
      <Route path="/application-success" element={<AgentRegistrationSuccess />} />
      <Route path="/application-status" element={<ApplicationStatus />} />
      <Route path="/setup-password" element={<SetupPassword />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/verify-otp" element={<VerifyOTP />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/staff/accept-invitation/:token" element={<AcceptStaffInvitation />} />
      <Route path="/team-registration" element={<TeamRegistration />} />

      {/* Student Specific Auth Routes */}
      <Route path="/student/setup-password" element={<StudentSetupPassword />} />
      <Route path="/student/forgot-password" element={<StudentForgotPassword />} />
      <Route path="/student/verify-otp" element={<StudentVerifyOTP />} />
      <Route path="/student/reset-password" element={<StudentResetPassword />} />

      <Route path="/unauthorized" element={<Unauthorized />} />
      <Route path="/terms" element={<Terms />} />

      {/* Public Student Registration Routes - Requires Valid Referral */}
      <Route path="/student-registration" element={
        <RequireReferral>
          <PublicStudentRegistration />
        </RequireReferral>
      } />
      <Route path="/registration-success" element={<RegistrationSuccess />} />

      {/* 404 Page */}
      <Route path="/404" element={<NotFound />} />

      {/* TEMP Route for testing (old form) */}
      <Route path="/student-test" element={<StudentTestForm />} />






      {/* Protected Routes - Layout only, no path to avoid conflict with root landing page */}
      <Route
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        {/* Individual Protected Routes */}
        <Route
          path="dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        {/* Admins */}
        <Route
          path="admins"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <AdminList />
            </ProtectedRoute>
          }
        />
        <Route
          path="admins/view/:id"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <AdminDetailView />
            </ProtectedRoute>
          }
        />
        <Route
          path="email-scheduler"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <AdminEmailSender />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/mail-template"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <UniversityTemplates />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/mail-template/trash"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
              <UniversityTemplates />
            </ProtectedRoute>
          }
        />
        <Route
          path="templates/authorization-letter"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <AuthorizationLetterTemplate />
            </ProtectedRoute>
          }
        />
        <Route
          path="templates/authorization-sub-agent-letter"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <SubAgentAuthorizationLetterTemplate />
            </ProtectedRoute>
          }
        />
        <Route
          path="templates/addmission-letter"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <AddmissionLetterTemplate />
            </ProtectedRoute>
          }
        />
        <Route
          path="templates/admission-letter"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <AddmissionLetterTemplate />
            </ProtectedRoute>
          }
        />
        <Route
          path="templates/authorization-letter/preview"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <AuthorizationLetterPreview />
            </ProtectedRoute>
          }
        />

        {/* Staff Management */}
        <Route
          path="staff"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <StaffList />
            </ProtectedRoute>
          }
        />
        <Route
          path="staff/new"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <StaffForm />
            </ProtectedRoute>
          }
        />

        {/* Roles & Permissions */}
        <Route
          path="roles-permissions"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <RolesList />
            </ProtectedRoute>
          }
        />
        <Route
          path="roles-permissions/new"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <RoleForm />
            </ProtectedRoute>
          }
        />

        {/* Agents */}
        <Route
          path="agents"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COUNSELLOR]}>
              <AgentList />
            </ProtectedRoute>
          }
        />
        <Route
          path="agents/trash"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
              <AgentList />
            </ProtectedRoute>
          }
        />
        <Route
          path="agents/view/:id"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COUNSELLOR]}>
              <AgentDetailView />
            </ProtectedRoute>
          }
        />
        <Route
          path="agents/pending"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <PendingAgents />
            </ProtectedRoute>
          }
        />
        <Route
          path="agents/create"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COUNSELLOR]}>
              <AdminCreateAgent />
            </ProtectedRoute>
          }
        />
        <Route
          path="agents/bulk-history"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <BulkUploadHistory />
            </ProtectedRoute>
          }
        />
        <Route
          path="agents/bulk-update"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <AgentDataUpdate />
            </ProtectedRoute>
          }
        />
        <Route
          path="agents/staff-for-agent"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COUNSELLOR]}>
              <StaffForAgentForm />
            </ProtectedRoute>
          }
        />
        <Route
          path="sub-agents"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COUNSELLOR]}>
              <SubAgentList />
            </ProtectedRoute>
          }
        />
        <Route
          path="agents/:id"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COUNSELLOR]}>
              <AgentDetailView />
            </ProtectedRoute>
          }
        />
        <Route
          path="events"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <EventList />
            </ProtectedRoute>
          }
        />
        <Route
          path="events/trash"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
              <EventList />
            </ProtectedRoute>
          }
        />
        <Route
          path="events/create"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <CreateEvent />
            </ProtectedRoute>
          }
        />
        <Route
          path="events/:id/edit"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <CreateEvent />
            </ProtectedRoute>
          }
        />

        <Route
          path="documents/authorization-letter"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <AuthorizationLetters />
            </ProtectedRoute>
          }
        />
        <Route
          path="documents/authorization-letter/issue"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <IssueAuthorizationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="documents/Admision-Letter"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <AdmissionLetters />
            </ProtectedRoute>
          }
        />
        <Route
          path="documents/Admision-Letter/issue"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <IssueAdmissionLetterPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="documents/authorization-sub-agent-letter"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <SubAgentAuthorizationLetters />
            </ProtectedRoute>
          }
        />
        <Route
          path="documents/authorization-sub-agent-letter/issue"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <IssueSubAgentAuthorizationPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="my-authorization-letter"
          element={
            <ProtectedRoute allowedRoles={[ROLES.AGENT_STAFF]}>
              <MyAuthorizationLetter />
            </ProtectedRoute>
          }
        />

        {/* Counsellors */}
        <Route
          path="counsellors"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <CounsellorList />
            </ProtectedRoute>
          }
        />
        <Route
          path="counsellors/view/:id"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <CounsellorDetailView />
            </ProtectedRoute>
          }
        />
        <Route
          path="counsellors/create"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <AdminCreateCounsellor />
            </ProtectedRoute>
          }
        />


        <Route
          path="counsellors/assign/:id"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <CounsellorAssignment />
            </ProtectedRoute>
          }
        />

        {/* Universities */}
        <Route
          path="universities"
          element={
            <ProtectedRoute>
              <UniversityList />
            </ProtectedRoute>
          }
        />
        <Route
          path="universities/new"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <UniversityForm />
            </ProtectedRoute>
          }
        />
        <Route
          path="universities/:id"
          element={
            <ProtectedRoute>
              <UniversityDetails />
            </ProtectedRoute>
          }
        />
        <Route
          path="universities/:id/edit"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <UniversityForm />
            </ProtectedRoute>
          }
        />

        {/* Courses */}
        <Route
          path="courses"
          element={
            <ProtectedRoute>
              <CourseList />
            </ProtectedRoute>
          }
        />
        <Route
          path="courses/new"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <CourseForm />
            </ProtectedRoute>
          }
        />
        <Route
          path="courses/:id"
          element={
            <ProtectedRoute>
              <CourseDetails />
            </ProtectedRoute>
          }
        />
        <Route
          path="courses/:id/edit"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <CourseForm />
            </ProtectedRoute>
          }
        />

        {/* Students */}
        <Route
          path="students"
          element={
            <ProtectedRoute>
              <StudentList />
            </ProtectedRoute>
          }
        />
        <Route
          path="students/trash"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
              <StudentList />
            </ProtectedRoute>
          }
        />
        <Route
          path="students/create"
          element={
            <ProtectedRoute
              allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT, ROLES.AGENT_STAFF, ROLES.COUNSELLOR]}
            >
              <StudentForm />
            </ProtectedRoute>
          }
        />
        <Route
          path="students/new"
          element={
            <ProtectedRoute
              allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT, ROLES.AGENT_STAFF, ROLES.COUNSELLOR]}
            >
              <StudentForm />
            </ProtectedRoute>
          }
        />
        <Route
          path="students/:id"
          element={
            <ProtectedRoute>
              <StudentDetails />
            </ProtectedRoute>
          }
        />
        <Route
          path="students/:studentId/payments"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <StudentPaymentManage />
            </ProtectedRoute>
          }
        />
        <Route
          path="students/bulk-update"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <StudentDataUpdate />
            </ProtectedRoute>
          }
        />
        <Route
          path="students/agent-student-list"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COUNSELLOR]}>
              <StudentList />
            </ProtectedRoute>
          }
        />
        <Route
          path="students/student-for-agent"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COUNSELLOR]}>
              <StudentForAgentForm />
            </ProtectedRoute>
          }
        />
        <Route
          path="students/recruitment-change"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COUNSELLOR]}>
              <StudentRecruitmentChange />
            </ProtectedRoute>
          }
        />


        {/* Agent Applications */}
        <Route
          path="agent-application"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <ApplicationList />
            </ProtectedRoute>
          }
        />
        <Route
          path="applications/new"
          element={
            <ProtectedRoute
              allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}
            >
              <ApplicationForm />
            </ProtectedRoute>
          }
        />
        <Route
          path="applied-students"
          element={
            <ProtectedRoute
              allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT, ROLES.AGENT_STAFF, ROLES.COUNSELLOR]}
            >
              <AppliedStudents />
            </ProtectedRoute>
          }
        />
        <Route
          path="pending-students"
          element={
            <ProtectedRoute
              allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT, ROLES.AGENT_STAFF, ROLES.COUNSELLOR]}
            >
              <PendingStudents />
            </ProtectedRoute>
          }
        />

        <Route
          path="applications/:id/edit"
          element={
            <ProtectedRoute
              allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT, ROLES.AGENT_STAFF, ROLES.COUNSELLOR]}
            >
              <ApplicationForm />
            </ProtectedRoute>
          }
        />
        <Route
          path="student-applications/:studentId"
          element={
            <ProtectedRoute
              allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT, ROLES.AGENT_STAFF, ROLES.COUNSELLOR]}
            >
              <StudentApplicationsList />
            </ProtectedRoute>
          }
        />
        <Route
          path="applications/department/:departmentId"
          element={
            <ProtectedRoute
              allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COUNSELLOR]}
            >
              <AllApplicationsList />
            </ProtectedRoute>
          }
        />
        <Route
          path="applications"
          element={
            <ProtectedRoute
              allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT, ROLES.AGENT_STAFF, ROLES.COUNSELLOR]}
            >
              <AllApplicationsList />
            </ProtectedRoute>
          }
        />
        <Route
          path="applications/trash"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
              <AllApplicationsList />
            </ProtectedRoute>
          }
        />
        <Route
          path="applications/:id"
          element={
            <ProtectedRoute
              allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT, ROLES.AGENT_STAFF, ROLES.COUNSELLOR, ROLES.STUDENT]}
            >
              <ApplicationDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="notifications"
          element={
            <ProtectedRoute
              allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COUNSELLOR, ROLES.AGENT, ROLES.AGENT_STAFF]}
            >
              <NotificationsPage />
            </ProtectedRoute>
          }
        />

        {/* Fee Structures */}
        <Route
          path="fee-structures"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <FeeStructures />
            </ProtectedRoute>
          }
        />
        <Route
          path="fee-structures/create"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <FeeStructureCreate />
            </ProtectedRoute>
          }
        />
        <Route
          path="fee-structures/manage/:universityId"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <FeeStructureManage />
            </ProtectedRoute>
          }
        />

        {/* Commissions */}
        <Route
          path="commissions"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <CommissionList />
            </ProtectedRoute>
          }
        />
        <Route
          path="commissions/trash"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
              <CommissionList />
            </ProtectedRoute>
          }
        />
        <Route
          path="commissions/new"
          element={<Navigate to="/commissions" replace />}
        />
        <Route
          path="commissions/:id/edit"
          element={<Navigate to="/commissions" replace />}
        />

        {/* Payouts */}
        <Route
          path="payouts/pending"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT, ROLES.COUNSELLOR]}>
              <PendingPayout />
            </ProtectedRoute>
          }
        />
        <Route
          path="payouts/paid"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT, ROLES.COUNSELLOR]}>
              <PaidPayout />
            </ProtectedRoute>
          }
        />

        {/* Audit Logs */}
        <Route
          path="audit-logs"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
              <AuditLogList />
            </ProtectedRoute>
          }
        />

        {/* Agent Resources */}
        <Route
          path="agent/my-documents"
          element={
            <ProtectedRoute allowedRoles={[ROLES.AGENT, ROLES.COUNSELLOR]}>
              <MyDocuments />
            </ProtectedRoute>
          }
        />

        {/* Brochures */}
        <Route
          path="brochure/category-type"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <BrochureCategoryType />
            </ProtectedRoute>
          }
        />
        <Route
          path="brochure/category-type/trash"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
              <BrochureCategoryType />
            </ProtectedRoute>
          }
        />
        <Route
          path="brochure/university/:id"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT]}>
              <BrochureUniversityDetail />
            </ProtectedRoute>
          }
        />
        {/* Leaflets */}
        <Route
          path="leaflets"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <LeafLetType />
            </ProtectedRoute>
          }
        />
        <Route
          path="leaflets/trash"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
              <LeafLetType />
            </ProtectedRoute>
          }
        />
        <Route
          path="leaflets/university/:id"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT]}>
              <LeafletDetails />
            </ProtectedRoute>
          }
        />
        {/* Keep old routes as redirects */}
        <Route path="brochure/types" element={<Navigate to="/brochure/category-type" replace />} />
        <Route path="brochure/categories" element={<Navigate to="/brochure/category-type" replace />} />
        {/* University and Program route removed - now handled in master page */}
        {/* Brochure Detail route removed - now handled in master page */}
        <Route
          path="/application-stages"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT]}>
              <StagesManagement />
            </ProtectedRoute>
          }
        />
        <Route
          path="/application-department"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <DepartmentManagement />
            </ProtectedRoute>
          }
        />
        <Route
          path="/agent-sources"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <AgentSourceManagement />
            </ProtectedRoute>
          }
        />
        {/* Redirect old stages path */}
        <Route path="stages" element={<Navigate to="/application-stages" replace />} />

        {/* Custom Programs Refactored */}
        <Route
          path="/custom-programs/universities"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <CustomUniversities />
            </ProtectedRoute>
          }
        />
        <Route
          path="/custom-programs/universities/trash"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
              <CustomUniversities />
            </ProtectedRoute>
          }
        />
        <Route
          path="/custom-programs/categories"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <CustomCategories />
            </ProtectedRoute>
          }
        />
        <Route
          path="/custom-programs/categories/trash"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
              <CustomCategories />
            </ProtectedRoute>
          }
        />
        <Route
          path="/custom-programs/specializations"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <CustomSpecializations />
            </ProtectedRoute>
          }
        />
        <Route
          path="/custom-programs/specializations/trash"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
              <CustomSpecializations />
            </ProtectedRoute>
          }
        />
        <Route
          path="/custom-programs/programs"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <CustomPrograms />
            </ProtectedRoute>
          }
        />
        <Route
          path="/custom-programs/programs/trash"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
              <CustomPrograms />
            </ProtectedRoute>
          }
        />
        {/* Legacy redirect */}
        <Route path="/custom-programs" element={<Navigate to="/custom-programs/programs" replace />} />

        {/* Search & Apply */}
        <Route
          path="search-and-apply"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT, ROLES.AGENT_STAFF, ROLES.COUNSELLOR, ROLES.COUNSELLOR_STAFF, ROLES.STUDENT]}>
              <SearchAndApply />
            </ProtectedRoute>
          }
        />

        {/* Profile & Settings */}
        <Route path="profile" element={
          <ProtectedRoute>
            <RoleBasedProfile />
          </ProtectedRoute>
        } />
        <Route path="change-password" element={
          <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT, ROLES.COUNSELLOR, ROLES.STUDENT]}>
            <ChangePassword />
          </ProtectedRoute>
        } />
        <Route
          path="settings"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <Settings />
            </ProtectedRoute>
          }
        />
        <Route
          path="policies/terms"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <AdminTerms />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/mail-signatures"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <MailSignatures />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/mail-signatures/trash"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
              <MailSignatures />
            </ProtectedRoute>
          }
        />
        {/* Agent Specific Routes */}
        <Route
          path="agent/brochures"
          element={
            <ProtectedRoute allowedRoles={[ROLES.AGENT, ROLES.AGENT_STAFF, ROLES.COUNSELLOR, ROLES.COUNSELLOR_STAFF]}
            >
              <AgentBrochures />
            </ProtectedRoute>
          }
        />
        <Route
          path="agent/commissions"
          element={
            <ProtectedRoute allowedRoles={[ROLES.AGENT, ROLES.AGENT_STAFF, ROLES.COUNSELLOR, ROLES.COUNSELLOR_STAFF]}>
              <AgentCommissions />
            </ProtectedRoute>
          }
        />
        <Route
          path="agent/my-documents"
          element={
            <ProtectedRoute allowedRoles={[ROLES.AGENT, ROLES.AGENT_STAFF, ROLES.COUNSELLOR, ROLES.COUNSELLOR_STAFF]}>
              <MyDocuments />
            </ProtectedRoute>
          }
        />
        <Route
          path="agent/team"
          element={
            <ProtectedRoute allowedRoles={[ROLES.AGENT, ROLES.COUNSELLOR]}>
              <AgentStaffList />
            </ProtectedRoute>
          }
        />
        <Route
          path="agent/events-and-webinar"
          element={
            <ProtectedRoute allowedRoles={[ROLES.AGENT, ROLES.AGENT_STAFF]}>
              <AgentMyEvents />
            </ProtectedRoute>
          }
        />
        <Route path="agent/my-events" element={<Navigate to="/agent/events-and-webinar" replace />} />
        <Route path="agent/staff" element={<Navigate to="/agent/team" replace />} />

        {/* Agent / Counsellor Fee Structure Panel */}
        <Route
          path="agent/fee-structures"
          element={
            <ProtectedRoute allowedRoles={[ROLES.AGENT, ROLES.AGENT_STAFF, ROLES.COUNSELLOR]}>
              <AgentFeeUniversities />
            </ProtectedRoute>
          }
        />
        <Route
          path="agent/fee-structures/:universityId"
          element={
            <ProtectedRoute allowedRoles={[ROLES.AGENT, ROLES.AGENT_STAFF, ROLES.COUNSELLOR]}>
              <AgentFeeStructureView />
            </ProtectedRoute>
          }
        />

        {/* CRequest System — Agent Requests */}
        <Route
          path="agent/requests"
          element={
            <ProtectedRoute allowedRoles={[ROLES.AGENT, ROLES.AGENT_STAFF]}>
              <AgentRequests />
            </ProtectedRoute>
          }
        />
        <Route
          path="agent/requests/:id"
          element={
            <ProtectedRoute allowedRoles={[ROLES.AGENT, ROLES.AGENT_STAFF]}>
              <AgentRequests />
            </ProtectedRoute>
          }
        />

        {/* CRequest System — Counsellor Requests */}
        <Route
          path="counsellor/requests"
          element={
            <ProtectedRoute allowedRoles={[ROLES.COUNSELLOR]}>
              <CounsellorRequests />
            </ProtectedRoute>
          }
        />
        <Route
          path="counsellor/requests/:id"
          element={
            <ProtectedRoute allowedRoles={[ROLES.COUNSELLOR]}>
              <CounsellorRequests />
            </ProtectedRoute>
          }
        />

        {/* CRequest System — Admin All Requests */}
        <Route
          path="c-requests"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <AllCRequests />
            </ProtectedRoute>
          }
        />

        {/* CRequest System — Admin Manage Stages */}
        <Route
          path="c-request-stages"
          element={
            <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ADMIN]}>
              <CRequestStages />
            </ProtectedRoute>
          }
        />

        {/* Student Specific Routes */}
        <Route
          path="my-applications"
          element={
            <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
              <StudentApplications />
            </ProtectedRoute>
          }
        />
        <Route
          path="events-and-webinar"
          element={
            <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
              <StudentMyEvents />
            </ProtectedRoute>
          }
        />
        <Route path="my-events" element={<Navigate to="/events-and-webinar" replace />} />
      </Route>

      {/* 404 */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

function App() {
  return (
    <Provider store={store}>
      <ToastProvider>
        <NetworkErrorManager />
        <BrowserRouter>
          <AppContent />
        </BrowserRouter>
      </ToastProvider>
    </Provider>
  );
}

export default App;
