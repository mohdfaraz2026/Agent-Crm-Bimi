import React, { useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link } from "react-router-dom";
import {
    FiUsers,
    FiFileText,
    FiDollarSign,
    FiTrendingUp,
    FiGrid,
    FiBook,
    FiUserCheck,
    FiShield,
    FiClock,
    FiAward,
    FiCheckCircle,
    FiPlusCircle
} from "react-icons/fi";
import { ROLES } from "../../utils/constants";
import Card from "../../components/common/Card";
import Loading from "../../components/common/Loading";
import { useToast } from "../../components/ui/toast";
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

import { fetchDashboardData } from "../../store/slices/dashboardSlice";

const AdminDashboard = () => {
    const dispatch = useDispatch();
    const { stats, recentApplications, loading } = useSelector(
        (state) => state.dashboard,
    );
    const { user } = useSelector((state) => state.auth);
    const toast = useToast();

    useEffect(() => {
        dispatch(fetchDashboardData());
    }, [dispatch]);

    // Simplified StatCard to handle potentially undefined stats
    const safeStats = stats || {};
    const safeRecentApplications = recentApplications || [];

    const applicationTrendData = safeStats.applicationTrend || [
        { name: "Jan", applications: 0 },
        { name: "Feb", applications: 0 },
        { name: "Mar", applications: 0 },
        { name: "Apr", applications: 0 },
        { name: "May", applications: 0 },
        { name: "Jun", applications: 0 },
    ];

    const statusDistributionData = Object.entries(safeStats.applicationsByStatus || {}).map(([name, value]) => ({
        name: name || 'N/A',
        value,
        color: ['#312e81', '#3730a3', '#4338ca', '#4f46e5', '#6366f1', '#818cf8', '#a5b4fc', '#c7d2fe', '#e0e7ff'][Math.floor(Math.random() * 9)]
    }));
    const StatCard = ({ icon: Icon, label, value, color, trend, link }) => (
        <Card className="hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
                <div>
                    <p className="text-sm text-gray-600 mb-1">{label}</p>
                    <h3 className="text-2xl font-bold text-gray-900">
                        {value.toLocaleString()}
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
            {/* Header */}
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
                    <p className="text-gray-600 mt-1">
                        Welcome back! Here's what's happening today.
                    </p>
                </div>
            </div>

            {/* Main Stats Grid - Consolidated to remove gaps */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {/* Agent Activity Section */}
                <StatCard
                    icon={FiUsers}
                    label="Active Agents (5+ Apps)"
                    value={safeStats.activeAgents || 0}
                    color="bg-emerald-500"
                    trend={null}
                    link="/agents?status=approved"
                />
                <StatCard
                    icon={FiUsers}
                    label="Moderate Agents (2-4 Apps)"
                    value={safeStats.moderateAgents || 0}
                    color="bg-amber-500"
                    trend={null}
                    link="/agents?status=approved"
                />
                <StatCard
                    icon={FiUsers}
                    label="Inactive Agents (0-1 Apps)"
                    value={safeStats.inactiveAgents || 0}
                    color="bg-gray-400"
                    trend={null}
                    link="/agents?status=approved"
                />
                <StatCard
                    icon={FiClock}
                    label="Pending Approvals"
                    value={safeStats.pendingAgents || 0}
                    color="bg-blue-500"
                    trend={null}
                    link="/agents/pending"
                />

                {/* Core Stats Section */}
                <StatCard
                    icon={FiFileText}
                    label="Total Applications"
                    value={safeStats.totalApplications || 0}
                    color="bg-primary-500"
                    trend={null}
                    link="/applications"
                />
                <StatCard
                    icon={FiUserCheck}
                    label="Total Students"
                    value={safeStats.totalStudents || 0}
                    color="bg-green-500"
                    trend={null}
                    link="/students"
                />
                <StatCard
                    icon={FiTrendingUp}
                    label="Pending Payouts"
                    value={safeStats.pendingPayoutsCount || 0}
                    color="bg-amber-500"
                    link="/payouts/pending"
                />
                <StatCard
                    icon={FiCheckCircle}
                    label="Paid Payouts"
                    value={safeStats.paidPayoutsCount || 0}
                    color="bg-emerald-500"
                    link="/payouts/paid"
                />

                {/* Staff Management Section - Super Admin Only */}
                {user.role === ROLES.SUPER_ADMIN && (
                    <>
                        <StatCard
                            icon={FiShield}
                            label="Admin"
                            value={safeStats.totalAdminStaff || 0}
                            color="bg-orange-500"
                            trend={null}
                            link="/staff"
                        />
                        <StatCard
                            icon={FiUsers}
                            label="Agents"
                            value={safeStats.totalAgentStaff || 0}
                            color="bg-teal-500"
                            trend={null}
                            link="/agent/staff"
                        />
                    </>
                )}
            </div>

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
                                {`${window.location.origin}/student-registration?ref=${user?.uniqueId || ''}`}
                            </div>
                            <button
                                onClick={() => {
                                    navigator.clipboard.writeText(`${window.location.origin}/student-registration?ref=${user?.uniqueId || ''}`);
                                    toast.success("Student registration link copied!");
                                }}
                                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-bold transition-all shadow-md shadow-indigo-100 shrink-0 cursor-pointer"
                            >
                                Copy Link
                            </button>
                        </div>
                    </div>
                </Card>

                {/* Agent Registration Link */}
                <Card className="bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-100">
                    <div className="flex flex-col gap-4">
                        <div className="flex items-center gap-3">
                            <div className="p-3 bg-emerald-600 rounded-xl text-white shadow-lg shadow-emerald-100">
                                <FiPlusCircle size={24} />
                            </div>
                            <div>
                                <h3 className="text-xl font-bold text-gray-900">Agent Registration Link</h3>
                                <p className="text-sm text-gray-600 font-medium">Public link for new recruitment partners to apply for an account.</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="px-4 py-2.5 bg-white border border-emerald-200 rounded-lg text-sm font-mono text-emerald-700 flex-1 truncate">
                                {`${window.location.origin}/agent-register`}
                            </div>
                            <button
                                onClick={() => {
                                    navigator.clipboard.writeText(`${window.location.origin}/agent-register`);
                                    toast.success("Agent registration link copied!");
                                }}
                                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-bold transition-all shadow-md shadow-emerald-100 shrink-0 cursor-pointer"
                            >
                                Copy Link
                            </button>
                        </div>
                    </div>
                </Card>
            </div>

            {/* Pending Approvals Section */}
            {(safeStats.pendingAgents > 0 || safeStats.pendingCounsellors > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
                    {safeStats.pendingAgents > 0 && (
                        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-amber-100 rounded-lg text-amber-600">
                                    <FiClock size={20} />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-amber-900">{safeStats.pendingAgents} Pending Agent Approvals</p>
                                    <p className="text-xs text-amber-700">Agents waiting for account activation</p>
                                </div>
                            </div>
                            <Link to="/agent-application" className="text-xs font-bold text-amber-700 bg-white px-3 py-1.5 rounded-lg border border-amber-200 hover:bg-amber-100 transition-colors">
                                Review Now
                            </Link>
                        </div>
                    )}
                    {safeStats.pendingCounsellors > 0 && (
                        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-blue-100 rounded-lg text-blue-600">
                                    <FiClock size={20} />
                                </div>
                                <div >
                                    <p className="text-sm font-semibold text-blue-900">{safeStats.pendingCounsellors} Pending Counsellor Approvals</p>
                                    <p className="text-xs text-blue-700">Counsellors waiting for verification</p>
                                </div>
                            </div>
                            <Link to="/counsellors/pending" className="text-xs font-bold text-blue-700 bg-white px-3 py-1.5 rounded-lg border border-blue-200 hover:bg-blue-100 transition-colors">
                                Review Now
                            </Link>
                        </div>
                    )}
                </div>
            )}

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Applications Trend */}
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

                {/* Application Status Distribution */}
                <Card title="Application Stages Overview">
                    <div className="h-80 relative flex flex-col">
                        <div className="flex-1">
                            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                                <PieChart>
                                    <Pie
                                        data={statusDistributionData}
                                        cx="50%"
                                        cy="50%"
                                        labelLine={true}
                                        label={({ name, percent }) => {
                                            const truncatedName = name.length > 15 ? name.substring(0, 12) + '...' : name;
                                            return `${(percent * 100).toFixed(0)}% ${truncatedName}`;
                                        }}
                                        outerRadius={65}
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
                        {/* Improved Legend for Pie Chart - Handles Overflow */}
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
                        {/* Technical Description Label */}
                        <div className="mt-4 pt-2 border-t border-gray-100 text-center">
                            <p className="text-[10px] uppercase tracking-wider text-gray-400 font-bold">
                                Application Progress Distribution by Stage
                            </p>
                        </div>
                    </div>
                </Card>
            </div>

            {/* Bottom Section: Activity & Nationality */}
            <div className={`grid grid-cols-1 ${user.role === ROLES.SUPER_ADMIN ? 'lg:grid-cols-3' : 'lg:grid-cols-1'} gap-6`}>
                {/* Recent Activity (Audit Logs) - Super Admin only */}
                {user.role === ROLES.SUPER_ADMIN && (
                    <div className="lg:col-span-2">
                        <Card
                            title="Recent System Activity"
                            headerAction={
                                <Link to="/settings/audit-logs" className="text-primary-600 hover:underline text-sm font-medium">
                                    View All
                                </Link>
                            }
                        >
                            <div className="overflow-x-auto">
                                <table className="table table-sm">
                                    <thead>
                                        <tr>
                                            <th>User</th>
                                            <th>Action</th>
                                            <th>Date</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {safeStats.recentActivity?.length > 0 ? (
                                            safeStats.recentActivity.map((log) => (
                                                <tr key={log._id}>
                                                    <td className="whitespace-nowrap">
                                                        <div className="font-semibold">{log.userName || log.userId?.firstName || 'System'}</div>
                                                        <div className="text-xs text-gray-500">{log.userRole || 'System'}</div>
                                                    </td>
                                                    <td>
                                                        <div className="text-sm font-medium">{log.action}</div>
                                                        <div className="text-xs text-gray-400 line-clamp-1">{log.description}</div>
                                                    </td>
                                                    <td className="text-xs whitespace-nowrap">
                                                        {new Date(log.createdAt).toLocaleString(undefined, {
                                                            month: 'short',
                                                            day: 'numeric',
                                                            hour: '2-digit',
                                                            minute: '2-digit'
                                                        })}
                                                    </td>
                                                </tr>
                                            ))
                                        ) : (
                                            <tr>
                                                <td colSpan="3" className="text-center py-8 text-gray-500 italic">
                                                    No recent activity recorded
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </Card>
                    </div>
                )}

                {/* Student Distribution (Nationality) - Round Chart */}
                <div className={user.role === ROLES.SUPER_ADMIN ? '' : 'lg:col-span-1'}>
                    <Card title="Student Distribution (By Nationality)">
                        <div className="h-[400px] flex flex-col">
                            <div className="flex-1">
                                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                                    <PieChart>
                                        <Pie
                                            data={safeStats.nationalityDistribution || []}
                                            cx="50%"
                                            cy="50%"
                                            labelLine={true}
                                            label={({ name, percent }) => `${(percent * 100).toFixed(0)}% ${name}`}
                                            outerRadius={75}
                                            fill="#6366f1"
                                            dataKey="value"
                                        >
                                            {(safeStats.nationalityDistribution || []).map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={['#6366f1', '#818cf8', '#a5b4fc', '#c7d2fe', '#e0e7ff', '#4f46e5', '#4338ca'][index % 7]} />
                                            ))}
                                        </Pie>
                                        <Tooltip />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                            {/* Legend for Nationality Pie Chart */}
                            <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 px-4 max-h-24 overflow-y-auto pb-2">
                                {(safeStats.nationalityDistribution || []).map((item, index) => (
                                    <div key={index} className="flex items-center gap-1.5 whitespace-nowrap overflow-hidden text-ellipsis max-w-[150px]">
                                        <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: ['#6366f1', '#818cf8', '#a5b4fc', '#c7d2fe', '#e0e7ff', '#4f46e5', '#4338ca'][index % 7] }} />
                                        <span className="text-xs text-gray-600 truncate">
                                            {item.name}: {item.value}
                                        </span>
                                    </div>
                                ))}
                            </div>
                            {/* Technical Description Label */}
                            <div className="mt-2 pt-2 border-t border-gray-100 text-center">
                                <p className="text-[10px] uppercase tracking-wider text-gray-400 font-bold">
                                    Student Enrollment Volume by Nationality
                                </p>
                            </div>
                        </div>
                    </Card>
                </div>
            </div>

            {/* Recent Applications */}
            <Card
                title="Recent Applications"
                headerAction={
                    <Link to="/applications" className="text-primary-600 hover:underline text-sm font-medium">
                        View All
                    </Link>
                }
            >
                <div className="overflow-x-auto">
                    <table className="table">
                        <thead>
                            <tr>
                                <th>Student</th>
                                <th>Course</th>
                                <th>University</th>
                                <th>Status</th>
                                <th>Date</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {safeRecentApplications.length > 0 ? (
                                safeRecentApplications.map((app) => (
                                    <tr key={app._id}>
                                        <td>
                                            <div className="font-semibold">{app.studentId?.firstName} {app.studentId?.lastName}</div>
                                            <div className="text-xs text-gray-500">{app.studentId?.email}</div>
                                        </td>
                                        <td>{app.programSnapshot?.programName}</td>
                                        <td>{app.programSnapshot?.universityName}</td>
                                        <td>
                                            <span className={`badge ${app.stage === 'Arrival' ? 'badge-success' :
                                                app.stage === 'Admission' ? 'badge-primary' :
                                                    'badge-warning'
                                                }`}>
                                                {app.stage}
                                            </span>
                                        </td>
                                        <td className="text-sm text-gray-600">
                                            {new Date(app.createdAt).toLocaleDateString()}
                                        </td>
                                        <td>
                                            <Link
                                                to={`/applications/${app._id}`}
                                                className="btn btn-sm btn-ghost text-primary-600 hover:bg-primary-50 px-2"
                                            >
                                                View
                                            </Link>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="6" className="text-center py-8 text-gray-500 italic">
                                        No recent applications found
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>
        </div >
    );
};

export default AdminDashboard;
