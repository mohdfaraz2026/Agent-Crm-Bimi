import React, { useState, useEffect, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  FiUsers,
  FiFileText,
  FiDollarSign,
  FiTrendingUp,
  FiClock,
  FiPlusCircle,
  FiActivity,
  FiGrid,
  FiBook,
  FiEye,
  FiFolder,
  FiMail,
  FiPhone
} from "react-icons/fi";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import Card from "../../components/common/Card";
import Loading from "../../components/common/Loading";
import agentService from "../../services/agentService";
import counsellorService from "../../services/counsellorService";
import brochureService from "../../services/brochureService";
import { useToast } from "../../components/ui/toast";

const AgentDashboard = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useSelector((state) => state.auth);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState({
    myStudents: 0,
    myApplications: 0,
    totalEarnings: 0,
    pendingEarnings: 0,
    approvedEarnings: 0,
    paidEarnings: 0,
    applicationsByStatus: {},
    recentApplications: [],
    recentStudents: [],
    applicationTrend: [],
    staffBreakdown: [],
    stateDistribution: []
  });
  const [recentBrochures, setRecentBrochures] = useState([]);

  const [missingDocs, setMissingDocs] = useState([]);

  useEffect(() => {
    fetchDashboardData();
    checkMissingDocuments();
    fetchBrochures();
  }, []);

  const checkMissingDocuments = async () => {
    try {
      const isCounsellor = user?.role === 'COUNSELLOR' || user?.role === 'COUNSELLOR_STAFF';
      const service = isCounsellor ? counsellorService : agentService;

      // STAFF should check the parent entity's documents
      const entityId = (user?.role === 'AGENT_STAFF' || user?.role === 'COUNSELLOR_STAFF')
        ? (user?.agent_id || user?.counsellor_id)
        : (user?.id || user?._id);

      if (entityId) {
        const response = await service[isCounsellor ? 'getCounsellorById' : 'getAgentById'](entityId);
        const entityData = response.data?.agent || response.agent || response.data?.counsellor || response.counsellor || response.data || response;

        if (entityData) {
          const mandatoryDocs = isCounsellor
            ? ['idProof', 'companyLicence', 'counsellorPhoto', 'identityDocument', 'companyRegistration', 'companyPhoto', 'resume']
            : ['idProof', 'companyLicence', 'agentPhoto', 'identityDocument', 'companyRegistration', 'companyPhoto', 'resume'];

          const uploadedDocs = entityData.documents ? Object.keys(entityData.documents).filter(key => entityData.documents[key]) : [];
          const missing = mandatoryDocs.filter(doc => !uploadedDocs.includes(doc));
          setMissingDocs(missing);
        }
      }
    } catch (error) {
      console.error("Failed to check documents:", error);
    }
  };

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const isCounsellor = user?.role === 'COUNSELLOR' || user?.role === 'COUNSELLOR_STAFF';
      const service = isCounsellor ? counsellorService : agentService;

      const response = await service.getDashboardStats();
      if (response.success) {
        setData(response.data);
      }
    } catch (error) {
      console.error("Dashboard data fetch error:", error);
      toast.error("Failed to load dashboard metrics");
    } finally {
      setLoading(false);
    }
  };
  const fetchBrochures = async () => {
    try {
      const response = await brochureService.getAllBrochures();
      let brochures = response?.data || (Array.isArray(response) ? response : []);
      // Sort globally by newest first
      brochures = brochures.sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
      setRecentBrochures(brochures);
    } catch (error) {
      console.error("Failed to fetch brochures:", error);
    }
  };

  const statusDistributionData = Object.entries(data.applicationsByStatus || {}).map(([name, value]) => ({
    name,
    value,
    color: ['#312e81', '#3730a3', '#4338ca', '#4f46e5', '#6366f1', '#818cf8', '#a5b4fc', '#c7d2fe', '#e0e7ff'][Math.floor(Math.random() * 9)]
  }));

  const applicationTrendData = data.applicationTrend?.length > 0 ? data.applicationTrend : [
    { name: "Jan", applications: 0 },
    { name: "Feb", applications: 0 },
    { name: "Mar", applications: 0 },
    { name: "Apr", applications: 0 },
    { name: "May", applications: 0 },
    { name: "Jun", applications: 0 },
  ];
  const isMultipleUniversityEnabled =
    String(import.meta.env.VITE_MULTIPLE_UNIVERSITY || "")
      .trim()
      .toLowerCase() === "true";

  const groupedRecentBrochures = useMemo(() => {
    const groups = {};
    let activeFolderCount = 0;

    recentBrochures.forEach((doc) => {
      const upRaw = doc.university_program_id;
      const up = upRaw && typeof upRaw === "object" ? upRaw : null;
      const uniName = up?.name || doc.universityName || "BIMI Materials";
      const uniId =
        (typeof upRaw === "string" ? upRaw : null) ||
        up?._id ||
        up?.id ||
        doc.universityId ||
        doc.university_id ||
        uniName;
      const typeName = doc.document_type || "General";

      if (!groups[uniId]) {
        groups[uniId] = {
          id: uniId,
          name: uniName,
          types: {},
          totalDocs: 0,
        };
      }

      // If this is a new type/folder for this university
      if (!groups[uniId].types[typeName]) {
        if (activeFolderCount >= 6) return; // We already have 6 folders globally
        groups[uniId].types[typeName] = [];
        activeFolderCount++;
      }

      groups[uniId].types[typeName].push(doc);
      groups[uniId].totalDocs += 1;
    });

    // Remove empty universities (if any)
    return Object.values(groups).filter(g => Object.keys(g.types).length > 0);
  }, [recentBrochures]);

  const directTypeFolders = useMemo(() => {
    const folders = {};
    let activeFolderCount = 0;

    recentBrochures.forEach((doc) => {
      const typeName = doc.document_type || "General";
      
      // If this is a new folder
      if (!folders[typeName]) {
        if (activeFolderCount >= 6) return; // We already have 6 folders
        folders[typeName] = {
          count: 0,
          docs: [],
        };
        activeFolderCount++;
      }

      folders[typeName].count += 1;
      folders[typeName].docs.push(doc);
    });

    return Object.entries(folders).map(([typeName, data]) => ({
      typeName,
      count: data.count,
      docs: data.docs,
    }));
  }, [recentBrochures]);

  const studentReferralLink = `${window.location.origin}/student-registration?ref=${user?.uniqueId || ''}`;
  const teamReferralLink = `${window.location.origin}/team-registration?ref=${user?.uniqueId || ''}`;

  const StatCard = ({ icon: Icon, label, value, color, trend, link }) => (
    <Card className="hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-600 mb-1">{label}</p>
          <h3 className="text-2xl font-bold text-gray-900">
            {typeof value === 'number' ? value.toLocaleString() : value}
          </h3>
          {trend && (
            <p className="text-sm text-green-600 mt-1">
              <FiTrendingUp className="inline mr-1" size={14} />
              {trend}
            </p>
          )}
        </div>
        <div
          className={`h-12 w-12 rounded-lg ${color} flex items-center justify-center`}
        >
          <Icon size={24} className="text-white" />
        </div>
      </div>
      {link && (
        <Link
          to={link}
          className="text-primary-600 text-sm mt-3 inline-block hover:underline"
        >
          View Details →
        </Link>
      )}
    </Card>
  );

  return (
    <div className="space-y-6">
      {/* Missing Documents Alert */}
      {user?.role !== 'AGENT_STAFF' && missingDocs.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 animate-pulse">
          <div className="p-2 bg-red-100 rounded-lg text-red-600">
            <FiActivity className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-bold text-red-800">Action Required: Missing Documents</h3>
            <p className="text-xs text-red-600 mt-1">
              Please upload the following mandatory documents to activate full account features:
              <span className="font-bold ml-1">
                {missingDocs.map(d => d.replace(/([A-Z])/g, ' $1').trim().replace(/^./, str => str.toUpperCase())).join(', ')}
              </span>
            </p>
            <Link to="/profile" className="text-xs font-bold text-red-700 underline mt-2 inline-block hover:text-red-900">
              Go to Profile to Upload →
            </Link>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-600 mt-1">
            Welcome back! Here's what's happening today.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          <button
            onClick={() => navigate('/students/create')}
            className="btn btn-primary flex items-center justify-center gap-2 w-full sm:w-auto"
          >
            <FiPlusCircle /> Add Student
          </button>
          <button
            onClick={() => navigate('/pending-students')}
            className="btn btn-secondary flex items-center justify-center gap-2 border-primary-100 w-full sm:w-auto"
          >
            <FiActivity /> Apply Now
          </button>
        </div>
      </div>
      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          icon={FiFileText}
          label="Applications"
          value={data.myApplications || 0}
          color="bg-primary-500"
          link="/applied-students"
        />
        <StatCard
          icon={FiUsers}
          label="My Students"
          value={data.myStudents || 0}
          color="bg-green-500"
          link="/students"
        />
        <StatCard
          icon={FiDollarSign}
          label="Paid Payout"
          value={`${data.paidPayoutCount || 0} Applications`}
          color="bg-emerald-500"
          link="/payouts/paid"
        />
        <StatCard
          icon={FiClock}
          label="Pending Payout"
          value={`${data.pendingPayoutCount || 0} Applications`}
          color="bg-amber-500"
          link="/payouts/pending"
        />
      </div>

      {/* Relationship Manager Section - Premium Simple Theme */}
      {user?.relationalManager && (
        <Card className="mb-6 border border-gray-100 bg-white shadow-sm overflow-hidden">
          <div className="flex flex-col md:flex-row items-stretch md:items-center">
            {/* Left Decorator */}
            <div className="hidden md:block w-1.5 bg-blue-600 self-stretch" />
            
            <div className="flex-1 p-5 md:p-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-5">
                <div className="flex items-center gap-4 md:gap-5">
                  {/* Avatar with Initials */}
                  <div className="h-12 w-12 md:h-14 md:w-14 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white font-bold text-lg md:text-xl shadow-lg shadow-blue-200 shrink-0 border-2 border-white">
                    {(user.relationalManager.fullName || user.relationalManager.firstName || 'RM').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                  
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full text-[10px] font-black uppercase tracking-widest border border-blue-100">
                      <FiUsers size={10} />
                      Relationship Manager
                    </div>
                    <h3 className="text-lg md:text-xl font-extrabold text-gray-900 tracking-tight">
                      {user.relationalManager.fullName || `${user.relationalManager.firstName} ${user.relationalManager.lastName}`}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs md:text-sm text-gray-500 font-semibold tracking-tight">
                      <span>{user.relationalManager.designation}</span>
                      <span className="hidden sm:block w-1 h-1 bg-gray-300 rounded-full" />
                      <span className="text-blue-600 font-bold">{user.relationalManager.companyName}</span>
                    </div>
                  </div>
                </div>
                
                <div className="flex flex-col sm:flex-row items-stretch lg:items-center gap-3 w-full lg:w-auto">
                  <a 
                    href={`mailto:${user.relationalManager.email}`}
                    className="flex items-center justify-center gap-2 px-5 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 hover:border-gray-300 transition-all text-sm font-bold shadow-sm group/mail w-full lg:w-auto"
                  >
                    <FiMail size={16} className="text-gray-400 group-hover/mail:text-blue-600 transition-colors" />
                    <span>Email</span>
                  </a>
                  <a 
                    href={`tel:${user.relationalManager.countryCode || ''}${user.relationalManager.phone}`}
                    className="flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all text-sm font-black shadow-lg shadow-blue-200 group/phone w-full lg:w-auto"
                  >
                    <FiPhone size={16} className="text-blue-100 group-hover/phone:scale-110 transition-transform" />
                    <span>Call {user.relationalManager.countryCode || ''} {user.relationalManager.phone}</span>
                  </a>
                </div>
              </div>

              <div className="pt-4 border-t border-gray-50">
                <p className="text-[15px] text-gray-500 font-medium leading-relaxed">
                  Your Relationship Manager is here to assist you. Feel free to connect directly for any queries, support, or guidance.
                </p>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Referral Links Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Student Registration Link */}
        <Card className="bg-gradient-to-r from-indigo-50 to-blue-50 border-indigo-100">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-indigo-600 rounded-xl text-white shadow-lg shadow-indigo-100">
                <FiPlusCircle size={24} />
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-900">Student Referral Link</h3>
                <p className="text-sm text-gray-600 font-medium">Share this link to register students under your administration.</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-4 py-2.5 bg-white border border-indigo-200 rounded-lg text-sm font-mono text-indigo-700 flex-1 truncate">
                {studentReferralLink}
              </div>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(studentReferralLink);
                  toast.success("Student registration link copied!");
                }}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-bold transition-all shadow-md shadow-indigo-100 shrink-0 cursor-pointer"
              >
                Copy Link
              </button>
            </div>
          </div>
        </Card>

        {/* Team Registration Link */}
        <Card className="bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-100">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-emerald-600 rounded-xl text-white shadow-lg shadow-emerald-100">
                <FiPlusCircle size={24} />
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-900">Team Registration Link</h3>
                <p className="text-sm text-gray-600 font-medium">Public link for new team members to join your account.</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-4 py-2.5 bg-white border border-emerald-200 rounded-lg text-sm font-mono text-emerald-700 flex-1 truncate">
                {teamReferralLink}
              </div>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(teamReferralLink);
                  toast.success("Team registration link copied!");
                }}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-bold transition-all shadow-md shadow-emerald-100 shrink-0 cursor-pointer"
              >
                Copy Link
              </button>
            </div>
          </div>
        </Card>
      </div>

      <Card
        title="Recent Brochures"
        headerAction={
          <Link to="/agent/brochures" className="text-primary-600 hover:underline text-sm font-medium">
            View All
          </Link>
        }
      >
        <div className="space-y-4">
          {recentBrochures.length > 0 ? (
            isMultipleUniversityEnabled ? (
              groupedRecentBrochures.map((university) => (
                <div key={university.id} className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <FiBook className="text-indigo-600 shrink-0" />
                      <span className="font-bold text-slate-800 truncate">{university.name}</span>
                    </div>
                    <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-full whitespace-nowrap">
                      {university.totalDocs} docs
                    </span>
                  </div>

                  <div className="p-3 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {Object.entries(university.types).map(([typeName, docs]) => (
                      <button
                        key={`${university.id}-${typeName}`}
                        onClick={() => {
                          const firstDoc = docs?.[0] || {};
                          const upRaw = firstDoc.university_program_id;
                          const up = upRaw && typeof upRaw === "object" ? upRaw : null;

                          navigate('/agent/brochures', {
                            state: {
                              openPath: {
                                country: up?.country || firstDoc.country || null,
                                university:
                                  (typeof upRaw === "string" ? upRaw : null) ||
                                  up?._id ||
                                  up?.id ||
                                  university.id ||
                                  null,
                                type: typeName,
                              },
                            },
                          });
                        }}
                        className="group bg-[#f8fafc] rounded-2xl border border-slate-200 p-4 text-left hover:bg-white hover:shadow-md transition-all"
                      >
                        <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center mb-3">
                          <FiFolder size={24} />
                        </div>
                        <h3 className="text-base font-black text-slate-800 leading-tight line-clamp-2">
                          {typeName}
                        </h3>
                        <p className="mt-2 text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                          {docs.length} Files
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {directTypeFolders.map((folder) => (
                  <button
                    key={folder.typeName}
                    onClick={() =>
                      navigate('/agent/brochures', {
                        state: {
                          openPath: {
                            country: null,
                            university: null,
                            type: folder.typeName,
                          },
                        },
                      })
                    }
                    className="group bg-[#f8fafc] rounded-2xl border border-slate-200 p-4 text-left hover:bg-white hover:shadow-md transition-all"
                  >
                    <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center mb-3">
                      <FiFolder size={24} />
                    </div>
                    <h3 className="text-base font-black text-slate-800 leading-tight line-clamp-2">
                      {folder.typeName}
                    </h3>
                    <p className="mt-2 text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                      {folder.count} Files
                    </p>
                  </button>
                ))}
              </div>
            )
          ) : (
            <div className="text-center py-8 text-gray-500 italic">
              No recent brochures found
            </div>
          )}
        </div>
      </Card>

      {/* Recent Students & Applications */}
      <div className="space-y-6">
        {/* Recent Students */}
        <Card
          title="Recent Students"
          headerAction={
            <Link to="/students" className="text-primary-600 hover:underline text-sm font-medium">
              View All
            </Link>
          }
        >
          <div className="overflow-x-auto">
            <table className="table">
              <thead className="bg-[#f8fafc] border-y border-slate-200">
                <tr>
                  <th className="font-black text-slate-800 uppercase tracking-widest text-[12px] py-4">Name</th>
                  <th className="font-black text-slate-800 uppercase tracking-widest text-[12px] py-4">Passport</th>
                  <th className="font-black text-slate-800 uppercase tracking-widest text-[12px] py-4">Nationality</th>
                  <th className="font-black text-slate-800 uppercase tracking-widest text-[12px] py-4">Date</th>
                  <th className="text-center font-black text-slate-800 uppercase tracking-widest text-[12px] py-4">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.recentStudents?.length > 0 ? (
                  data.recentStudents.map((student) => (
                    <tr key={student._id}>
                      <td>
                        <div className="font-bold text-gray-900 text-base">{student.firstName} {student.lastName}</div>
                        <div className="text-sm text-slate-500 font-medium mt-0.5">{student.email}</div>
                      </td>
                      <td className="text-base font-bold text-gray-700">{student.passportNumber || 'N/A'}</td>
                      <td className="text-base font-bold text-gray-700">{student.nationality} </td>
                      <td className="text-base font-bold text-gray-700">
                        {new Date(student.createdAt).toLocaleDateString()}
                      </td>
                      <td className="text-center">
                        <Link
                          to={`/students/${student._id}`}
                          className="btn btn-xs bg-blue-600 hover:bg-blue-700 text-white border-none h-8 min-h-0 px-4 text-[11px] font-bold flex items-center justify-center gap-1 mx-auto w-fit"
                        >
                          <FiEye size={13} /> View Profile
                        </Link>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="4" className="text-center py-8 text-gray-500 italic">
                      No recent students found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Recent Applications */}
        <Card
          title="Recent Applications"
          headerAction={
            <Link to="/applied-students" className="text-primary-600 hover:underline text-sm font-medium">
              View All
            </Link>
          }
        >
          <div className="overflow-x-auto">
            <table className="table">
              <thead className="bg-[#f8fafc] border-y border-slate-200">
                <tr>
                  <th className="font-black text-slate-800 uppercase tracking-widest text-[12px] py-4">Student</th>
                  <th className="font-black text-slate-800 uppercase tracking-widest text-[12px] py-4">University</th>
                  <th className="font-black text-slate-800 uppercase tracking-widest text-[12px] py-4">Status</th>
                  <th className="font-black text-slate-800 uppercase tracking-widest text-[12px] py-4">Date</th>
                  <th className="text-center font-black text-slate-800 uppercase tracking-widest text-[12px] py-4">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.recentApplications?.length > 0 ? (
                  data.recentApplications.map((app) => (
                    <tr key={app._id}>
                      <td>
                        <div className="font-bold text-gray-900 text-base">{app.studentId?.firstName} {app.studentId?.lastName}</div>
                        <div className="text-sm text-slate-500 font-medium mt-0.5">{app.studentId?.email}</div>
                      </td>
                      <td className="text-sm font-bold text-gray-700 truncate max-w-[180px]">{app.programSnapshot?.universityName}</td>
                      <td>
                        <span className={`badge font-black text-xs py-3 h-auto uppercase tracking-tighter ${app.stage === 'Arrival' ? 'badge-success' :
                          app.stage === 'Admission' ? 'badge-primary' :
                            'badge-warning'
                          }`}>
                          {app.stage}
                        </span>
                      </td>
                      <td className="text-base font-bold text-gray-700">
                        {new Date(app.createdAt).toLocaleDateString()}
                      </td>
                      <td className="text-center">
                        <Link
                          to={`/applications/${app._id}`}
                          className="btn btn-xs bg-blue-600 hover:bg-blue-700 text-white border-none h-8 min-h-0 px-4 text-[11px] font-bold flex items-center justify-center gap-1 mx-auto w-fit"
                        >
                          <FiEye size={13} /> View Details
                        </Link>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="4" className="text-center py-8 text-gray-500 italic">
                      No recent applications found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Charts */}
      <div className="space-y-6">
        {/* Applications Trend - Full Width */}
        <Card title="Applications Trend">
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={applicationTrendData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Legend verticalAlign="bottom" height={36} />
                <Bar dataKey="applications" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Side-by-Side Pie Charts */}
        <div className="grid grid-cols-1 gap-6">
          {/* Application Status Distribution */}
          <Card title="Application Stages Overview">
            <div className="h-[500px] relative flex flex-col">
              <div className="flex-1">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={statusDistributionData}
                      cx="50%"
                      cy="50%"
                      labelLine={true}
                      label={({ cx, cy, midAngle, outerRadius, name, percent }) => {
                        const RADIAN = Math.PI / 180;
                        const radius = outerRadius + 20;
                        const x = cx + radius * Math.cos(-midAngle * RADIAN);
                        const y = cy + radius * Math.sin(-midAngle * RADIAN);
                        const truncatedName = name.length > 15 ? name.substring(0, 12) + '...' : name;
                        
                        return (
                          <text
                            x={x}
                            y={y}
                            fill="#374151"
                            textAnchor={x > cx ? 'start' : 'end'}
                            dominantBaseline="central"
                            fontSize="12"
                            fontWeight="600"
                          >
                            {`${(percent * 100).toFixed(0)}% ${truncatedName}`}
                          </text>
                        );
                      }}
                      outerRadius={120}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {statusDistributionData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value, name) => [value, name]} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              {/* Improved Legend for Pie Chart */}
              <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 px-4 max-h-24 overflow-y-auto">
                {statusDistributionData.map((item, index) => (
                  <div key={index} className="flex items-center gap-1.5 whitespace-nowrap overflow-hidden text-ellipsis max-w-[200px]">
                    <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                    <span className="text-xs text-gray-600 truncate">
                      {item.name}: {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          {/* Student Distribution (State) */}
          <Card title="Student Distribution (By State)">
            <div className="h-[500px] flex flex-col">
              <div className="flex-1">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={data.stateDistribution || []}
                      cx="50%"
                      cy="50%"
                      labelLine={true}
                      label={({ cx, cy, midAngle, outerRadius, name, percent }) => {
                        const RADIAN = Math.PI / 180;
                        const radius = outerRadius + 20;
                        const x = cx + radius * Math.cos(-midAngle * RADIAN);
                        const y = cy + radius * Math.sin(-midAngle * RADIAN);
                        
                        return (
                          <text
                            x={x}
                            y={y}
                            fill="#374151"
                            textAnchor={x > cx ? 'start' : 'end'}
                            dominantBaseline="central"
                            fontSize="12"
                            fontWeight="600"
                          >
                            {`${(percent * 100).toFixed(0)}% ${name}`}
                          </text>
                        );
                      }}
                      outerRadius={120}
                      fill="#6366f1"
                      dataKey="value"
                    >
                      {(data.stateDistribution || []).map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={['#312e81', '#3730a3', '#4338ca', '#4f46e5', '#6366f1', '#818cf8', '#a5b4fc', '#c7d2fe', '#e0e7ff'][index % 9]} />
                      ))}
                    </Pie>
                      <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              {/* Legend for State Pie Chart */}
              <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 px-4 max-h-24 overflow-y-auto pb-2">
                {(data.stateDistribution || []).map((item, index) => (
                  <div key={index} className="flex items-center gap-1.5 whitespace-nowrap overflow-hidden text-ellipsis max-w-[150px]">
                    <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: ['#312e81', '#3730a3', '#4338ca', '#4f46e5', '#6366f1', '#818cf8', '#a5b4fc', '#c7d2fe', '#e0e7ff'][index % 9] }} />
                    <span className="text-sm font-medium text-gray-700 truncate">
                      {item.name}: {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default AgentDashboard;
