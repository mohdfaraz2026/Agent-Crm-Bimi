import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  FileText, User, CheckCircle, Clock, Upload, Plus,
  UserCheck, Phone, ArrowRight, GraduationCap, MapPin,
  Calendar, BookOpen, TrendingUp,
  ChevronRight, Mail, Globe
} from 'lucide-react';
import { useToast } from "../../components/ui/toast";
import apiClient from '../../services/apiClient';
import ProgramDetailsModal from '../../components/students/ProgramDetailsModal';

const StudentDashboard = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useSelector(state => state.auth);
  const [loading, setLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState({
    profile: null,
    applications: [],
    stats: { totalApplications: 0, profileCompletion: 0, documentsUploaded: 0 }
  });
  const [selectedApp, setSelectedApp] = useState(null);

  useEffect(() => { fetchDashboardData(); }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const profileRes = await apiClient.get('/students/me');
      const profile = profileRes.data?.data?.student || profileRes.data?.student || profileRes.data?.data || profileRes.data;

      const completionData = calculateProfileCompletion(profile);

      let applications = [];
      try {
        const appsRes = await apiClient.get('/applications');
        applications = appsRes.data.data || appsRes.data || [];
      } catch { applications = []; }

      const docsCount = profile.documents
        ? (typeof profile.documents === 'object' && !Array.isArray(profile.documents)
          ? Object.keys(profile.documents).filter(k => profile.documents[k]).length
          : (Array.isArray(profile.documents) ? profile.documents.length : 0))
        : 0;

      const stats = {
        totalApplications: applications.length,
        profileCompletion: completionData.overall,
        profileCompletionData: completionData,
        documentsUploaded: docsCount,
      };

      setDashboardData({ profile, applications: applications.slice(0, 5), stats });
    } catch {
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const calculateProfileCompletion = (profile) => {
    const sections = {
      personal: { weight: 30, fields: ['firstName', 'lastName', 'email', 'phone', 'dateOfBirth', 'gender', 'nationality', 'maritalStatus'], completed: 0, total: 8 },
      address: { weight: 15, fields: ['address', 'city', 'state', 'country', 'postalCode'], completed: 0, total: 5 },
      passport: { weight: 10, fields: ['passportNumber', 'passportExpiry'], completed: 0, total: 2 },
      education: { weight: 25, fields: ['highestLevel', 'academicLevel', 'schoolsAttended'], completed: 0, total: 3 },
      testScores: { weight: 15, fields: ['examType', 'overallScore'], completed: 0, total: 2 },
      documents: { weight: 5, fields: ['documents'], completed: 0, total: 1 }
    };

    Object.keys(sections).forEach(key => {
      const s = sections[key];
      s.fields.forEach(field => {
        if (field === 'schoolsAttended') { if (profile.schoolsAttended?.length > 0) s.completed++; }
        else if (field === 'documents') { if (profile.documents && (Array.isArray(profile.documents) ? profile.documents.length > 0 : Object.keys(profile.documents).length > 0)) s.completed++; }
        else { if (profile[field]) s.completed++; }
      });
    });

    let totalWeightedScore = 0;
    Object.values(sections).forEach(s => {
      totalWeightedScore += ((s.completed / s.total) * 100 * s.weight) / 100;
    });

    return {
      overall: Math.round(totalWeightedScore),
      sections,
      missingCritical: {
        noDocuments: !profile.documents || (Array.isArray(profile.documents) ? profile.documents.length === 0 : Object.keys(profile.documents).length === 0),
        noEducation: !profile.schoolsAttended || profile.schoolsAttended.length === 0,
        noTestScores: !profile.examType || !profile.overallScore,
        noPassport: !profile.passportNumber
      }
    };
  };

  const getStatusConfig = (status) => {
    const map = {
      submitted: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Submitted' },
      documents_verified: { bg: 'bg-cyan-100', text: 'text-cyan-700', label: 'Docs Verified' },
      university_applied: { bg: 'bg-indigo-100', text: 'text-indigo-700', label: 'University Applied' },
      offer_received: { bg: 'bg-purple-100', text: 'text-purple-700', label: 'Offer Received' },
      accepted: { bg: 'bg-green-100', text: 'text-green-700', label: 'Accepted' },
      rejected: { bg: 'bg-red-100', text: 'text-red-700', label: 'Rejected' },
      enrolled: { bg: 'bg-emerald-100', text: 'text-emerald-700', label: 'Enrolled' },
    };
    return map[status] || { bg: 'bg-gray-100', text: 'text-gray-600', label: status?.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ') || 'Unknown' };
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-4 border-blue-100 border-t-blue-600 animate-spin" />
          <p className="text-sm text-gray-500 font-medium">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  const { profile, applications, stats } = dashboardData;
  const missing = stats.profileCompletionData?.missingCritical || {};
  const completion = stats.profileCompletion;

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-8">

      {/* ── Welcome Header */}
      <div className="rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-700 px-6 py-5">
        <p className="text-blue-200 text-xs font-semibold uppercase tracking-widest mb-1">Student Portal</p>
        <h1 style={{ color: 'white' }} className="text-2xl font-bold">
          Welcome back, {profile?.firstName || user?.firstName || 'Student'}! 👋
        </h1>
        <p className="text-blue-200 text-sm mt-1">Here's your application journey at a glance</p>
      </div>

      {/* ── Action Banners — Complete Profile + Education (ABOVE profile summary) */}
      {
        (completion < 100 || missing.noEducation) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Complete Your Profile */}
            {completion < 100 && (
              <button
                onClick={() => navigate('/profile')}
                className="group flex items-start gap-4 bg-gradient-to-br from-amber-50 to-orange-50 border border-orange-200 rounded-2xl p-5 text-left hover:shadow-md transition-all hover:border-orange-300"
              >
                <div className="w-11 h-11 rounded-xl bg-orange-100 flex items-center justify-center shrink-0">
                  <User className="w-5 h-5 text-orange-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-gray-900 text-sm">Complete Your Profile</p>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                    Your profile is <span className="font-semibold text-orange-600">{completion}%</span> complete. Fill in missing details to boost your chances.
                  </p>
                  {/* Progress bar */}
                  <div className="mt-3 bg-orange-100 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-orange-400 to-orange-500 rounded-full transition-all"
                      style={{ width: `${completion}%` }}
                    />
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-orange-400 shrink-0 mt-0.5 group-hover:translate-x-0.5 transition-transform" />
              </button>
            )}

            {/* Add Education History */}
            {missing.noEducation && (
              <button
                onClick={() => navigate('/profile')}
                className="group flex items-start gap-4 bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200 rounded-2xl p-5 text-left hover:shadow-md transition-all hover:border-blue-300"
              >
                <div className="w-11 h-11 rounded-xl bg-blue-100 flex items-center justify-center shrink-0">
                  <GraduationCap className="w-5 h-5 text-blue-600" />
                </div>
                <div className="flex-1">
                  <p className="font-bold text-gray-900 text-sm">Add Education History</p>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                    Add your schools, colleges & degrees to strengthen your university applications.
                  </p>
                  <p className="mt-3 text-xs font-bold text-blue-600 flex items-center gap-1">
                    Add Now <ArrowRight className="w-3 h-3" />
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-blue-400 shrink-0 mt-0.5 group-hover:translate-x-0.5 transition-transform" />
              </button>
            )}
          </div>
        )
      }

      {/* ── Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          onClick={() => navigate('/my-applications')}
          className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex items-center gap-4 hover:shadow-md transition-shadow text-left"
        >
          <div className="w-11 h-11 bg-blue-50 rounded-xl flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <p className="text-2xl font-black text-gray-900">{stats.totalApplications}</p>
            <p className="text-sm font-semibold text-gray-600 mt-0.5">Applications</p>
            <p className="text-xs text-gray-400">Total submitted</p>
          </div>
        </button>
        <button
          onClick={() => navigate('/profile')}
          className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex items-center gap-4 hover:shadow-md transition-shadow text-left"
        >
          <div className="w-11 h-11 bg-purple-50 rounded-xl flex items-center justify-center shrink-0">
            <Upload className="w-5 h-5 text-purple-600" />
          </div>
          <div>
            <p className="text-2xl font-black text-gray-900">{stats.documentsUploaded}</p>
            <p className="text-sm font-semibold text-gray-600 mt-0.5">Documents</p>
            <p className="text-xs text-gray-400">Files uploaded</p>
          </div>
        </button>
      </div>

      {/* ── Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* LEFT: Applications + Quick Actions */}
        <div className="lg:col-span-2 space-y-5">

          {/* Recent Applications */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm">
            <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-gray-50">
              <h2 className="text-base font-bold text-gray-900">Recent Applications</h2>
              {applications.length > 0 && (
                <button
                  onClick={() => navigate('/my-applications')}
                  className="text-xs text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-1"
                >
                  View All <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="p-4">
              {applications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <div className="w-14 h-14 bg-gray-50 rounded-2xl flex items-center justify-center mb-3">
                    <FileText className="w-7 h-7 text-gray-300" />
                  </div>
                  <p className="text-gray-700 font-semibold text-sm">No applications yet</p>
                  <p className="text-xs text-gray-400 mt-1 max-w-[200px]">Start your journey by applying to universities</p>
                  <button
                    onClick={() => navigate('/search-and-apply')}
                    className="mt-4 px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" /> Browse Programs
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {applications.map((app) => {
                    const cfg = getStatusConfig(app.stage);
                    return (
                      <div
                        key={app._id}
                        onClick={() => setSelectedApp(app)}
                        className="flex items-center gap-4 p-3.5 rounded-xl border border-gray-100 hover:bg-gray-50 hover:border-gray-200 cursor-pointer transition-all group"
                      >
                        <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center shrink-0">
                          <GraduationCap className="w-5 h-5 text-blue-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-gray-900 truncate">
                            {app.programSnapshot?.universityName || 'University Name'}
                          </p>
                          <p className="text-xs text-gray-500 truncate mt-0.5">
                            {app.programSnapshot?.programName || 'Program Name'}
                          </p>
                        </div>
                        <span className={`shrink-0 px-2.5 py-1 rounded-full text-[10.5px] font-semibold ${cfg.bg} ${cfg.text}`}>
                          {cfg.label}
                        </span>
                        <ChevronRight className="w-4 h-4 text-gray-300 shrink-0 group-hover:text-gray-500 transition-colors" />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Quick Actions */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <h2 className="text-base font-bold text-gray-900 mb-4">Quick Actions</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <QuickBtn icon={BookOpen} label="Browse Programs" color="blue" onClick={() => navigate('/search-and-apply')} />
              <QuickBtn icon={User} label="My Profile" color="green" onClick={() => navigate('/profile')} />
              <QuickBtn icon={Upload} label="Upload Docs" color="purple" onClick={() => navigate('/profile')} />
              <QuickBtn icon={CheckCircle} label="Applications" color="gray" onClick={() => navigate('/my-applications')} />
            </div>
          </div>
        </div>

        {/* RIGHT: Sidebar */}
        <div className="space-y-5">

          {/* Profile Summary */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            {/* Avatar / Top */}
            <div className="bg-gradient-to-br from-gray-50 to-gray-100 px-5 pt-5 pb-4 flex items-center gap-3 border-b border-gray-100">
              <div className="w-12 h-12 rounded-2xl bg-blue-600 flex items-center justify-center text-white font-bold text-lg shrink-0">
                {(profile?.firstName?.[0] || user?.firstName?.[0] || 'S').toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="font-bold text-gray-900 text-sm truncate">
                  {profile?.firstName ? `${profile.firstName} ${profile.lastName || ''}` : user?.firstName || 'Student'}
                </p>
                <p className="text-xs text-gray-400 truncate">{profile?.email || user?.email || ''}</p>
              </div>
            </div>

            <div className="p-5 space-y-3.5">
              <ProfileRow icon={MapPin} label="Location" value={profile?.city && profile?.country ? `${profile.city}, ${profile.country}` : 'Not set'} />
              <ProfileRow icon={GraduationCap} label="Education" value={profile?.highestLevel || 'Not set'} />
              <ProfileRow icon={Globe} label="Nationality" value={profile?.nationality || 'Not set'} />
              <ProfileRow icon={Calendar} label="Test Score" value={profile?.examType && profile?.overallScore ? `${profile.examType}: ${profile.overallScore}` : 'Not set'} />
            </div>

            {/* Completion bar */}
            <div className="px-5 pb-4">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs text-gray-400 font-medium">Profile Completion</span>
                <span className="text-xs font-bold text-gray-700">{completion}%</span>
              </div>
              <div className="bg-gray-100 rounded-full h-2 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${completion >= 80 ? 'bg-green-500' : completion >= 50 ? 'bg-blue-500' : 'bg-orange-500'}`}
                  style={{ width: `${completion}%` }}
                />
              </div>
            </div>

            <div className="px-5 pb-5">
              <button
                onClick={() => navigate('/profile')}
                className="w-full py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
              >
                <UserCheck className="w-4 h-4" />
                View Full Profile
              </button>
            </div>
          </div>

          {/* Other missing alerts (Test Scores / Documents) */}
          {missing.noTestScores && (
            <AlertBanner
              icon={FileText}
              title="Add Test Scores"
              desc="Add IELTS / TOEFL scores to complete your profile."
              color="purple"
              onClick={() => navigate('/profile')}
              btnLabel="Add Scores"
            />
          )}

          {missing.noDocuments && (
            <AlertBanner
              icon={Upload}
              title="Upload Documents"
              desc="Upload your passport, certificates and required docs."
              color="red"
              onClick={() => navigate('/profile')}
              btnLabel="Upload Now"
            />
          )}

        </div>
      </div>

      {/* Application Details Modal */}
      {
        selectedApp && (
          <ProgramDetailsModal
            isOpen={!!selectedApp}
            onClose={() => setSelectedApp(null)}
            application={selectedApp}
          />
        )
      }
    </div >
  );
};

// ── Sub-components ─────────────────────────────────────

const StatCard = ({ icon: Icon, label, value, sub, color, onClick, className = '' }) => {
  const palette = {
    blue: { bg: 'bg-blue-50', icon: 'text-blue-600', val: 'text-blue-700' },
    purple: { bg: 'bg-purple-50', icon: 'text-purple-600', val: 'text-purple-700' },
    green: { bg: 'bg-green-50', icon: 'text-green-600', val: 'text-green-700' },
  };
  const c = palette[color] || palette.blue;
  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-2xl border border-gray-100 shadow-sm p-5 ${onClick ? 'cursor-pointer hover:shadow-md transition-shadow' : ''} ${className}`}
    >
      <div className={`w-10 h-10 ${c.bg} rounded-xl flex items-center justify-center mb-3`}>
        <Icon className={`w-5 h-5 ${c.icon}`} />
      </div>
      <p className={`text-2xl font-black ${c.val}`}>{value}</p>
      <p className="text-sm font-semibold text-gray-700 mt-0.5">{label}</p>
      <p className="text-xs text-gray-400 mt-0.5">{sub}</p>
    </div>
  );
};

const QuickBtn = ({ icon: Icon, label, color, onClick }) => {
  const palette = {
    blue: 'bg-blue-50   hover:bg-blue-100   text-blue-700',
    green: 'bg-green-50  hover:bg-green-100  text-green-700',
    purple: 'bg-purple-50 hover:bg-purple-100 text-purple-700',
    gray: 'bg-gray-50   hover:bg-gray-100   text-gray-700',
  };
  return (
    <button
      onClick={onClick}
      className={`${palette[color]} rounded-xl p-4 transition-colors flex flex-col items-center gap-2 text-xs font-semibold`}
    >
      <Icon className="w-5 h-5" />
      <span className="text-center leading-tight">{label}</span>
    </button>
  );
};

const ProfileRow = ({ icon: Icon, label, value }) => (
  <div className="flex items-start gap-3">
    <div className="w-7 h-7 bg-gray-50 rounded-lg flex items-center justify-center shrink-0 mt-0.5">
      <Icon className="w-3.5 h-3.5 text-gray-400" />
    </div>
    <div className="min-w-0">
      <p className="text-[10.5px] text-gray-400 font-medium uppercase tracking-wider">{label}</p>
      <p className="text-sm text-gray-800 font-medium mt-0.5 truncate">{value}</p>
    </div>
  </div>
);

const AlertBanner = ({ icon: Icon, title, desc, color, onClick, btnLabel }) => {
  const palette = {
    purple: { wrap: 'from-purple-50 to-violet-50 border-purple-200', icn: 'bg-purple-100', ico: 'text-purple-600', btn: 'text-purple-600 hover:text-purple-700' },
    red: { wrap: 'from-red-50 to-pink-50 border-red-200', icn: 'bg-red-100', ico: 'text-red-600', btn: 'text-red-600 hover:text-red-700' },
  };
  const c = palette[color] || palette.purple;
  return (
    <div className={`bg-gradient-to-br ${c.wrap} border rounded-2xl p-4`}>
      <div className="flex items-start gap-3">
        <div className={`w-9 h-9 ${c.icn} rounded-xl flex items-center justify-center shrink-0`}>
          <Icon className={`w-4 h-4 ${c.ico}`} />
        </div>
        <div>
          <p className="text-sm font-bold text-gray-900">{title}</p>
          <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{desc}</p>
          <button onClick={onClick} className={`mt-2 text-xs font-bold ${c.btn} flex items-center gap-1`}>
            {btnLabel} <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default StudentDashboard;
