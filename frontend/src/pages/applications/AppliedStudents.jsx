import React, { useState, useEffect } from 'react';
import { Search, X, RefreshCw, PlusCircle, Eye } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import applicationService from '../../services/applicationService';
import { useToast } from '../../components/ui/toast';
import { ROLES } from '../../utils/constants';

const AppliedStudents = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const toast = useToast();
    const { user } = useSelector((state) => state.auth);

    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterRole, setFilterRole] = useState('All');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 10,
        totalItems: 0,
        totalPages: 0,
    });

    // Fetch applied students on component mount or location change
    useEffect(() => {
        fetchAppliedStudents();
    }, [location.search]);

    const fetchAppliedStudents = async () => {
        try {
            setLoading(true);
            const queryParams = new URLSearchParams(location.search);
            const mine = queryParams.get('mine');

            const response = await applicationService.getAppliedStudents({ mine: mine || undefined });
            setStudents(response.data || []);
            setPagination({
                page: 1,
                limit: response.data?.length || 10,
                totalItems: response.data?.length || 0,
                totalPages: 1,
            });
        } catch (err) {
            console.error('Error fetching applied students:', err);
            toast.error(err.response?.data?.message || 'Failed to fetch applied students');
        } finally {
            setLoading(false);
        }
    };

    // Filter students based on search term and filters
    const filteredStudents = students.filter(student => {
        let matchesSearch = true;
        let matchesRole = true;
        let matchesDate = true;

        if (searchTerm) {
            const search = searchTerm.toLowerCase();
            matchesSearch = (
                student.firstName?.toLowerCase().includes(search) ||
                student.lastName?.toLowerCase().includes(search) ||
                student.email?.toLowerCase().includes(search) ||
                student.phone?.toLowerCase().includes(search) ||
                student.nationality?.toLowerCase().includes(search) ||
                student.uniqueId?.toLowerCase().includes(search) ||
                student.studentId?.toLowerCase().includes(search)
            );
        }

        if (filterRole !== 'All') {
            matchesRole = student.referredByRole === filterRole;
        }

        if (startDate && endDate) {
            const studentDate = new Date(student.createdAt);
            const start = new Date(startDate);
            start.setHours(0, 0, 0, 0);
            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999);
            matchesDate = studentDate >= start && studentDate <= end;
        }

        return matchesSearch && matchesRole && matchesDate;
    });

    const resetFilters = () => {
        setSearchTerm('');
        setFilterRole('All');
        setStartDate('');
        setEndDate('');
        fetchAppliedStudents();
    };

    return (
        <div className="p-6">
            {/* Header */}
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Students', link: '/students' },
                    { label: new URLSearchParams(location.search).get('mine') === 'true' ? 'My Applied Students' : 'All Applied Students' }
                ]}
            />

            <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-6">
                <h1 className="text-2xl font-bold text-gray-800">
                    {new URLSearchParams(location.search).get('mine') === 'true' ? 'My Applied Students' : 'All Applied Students'}
                </h1>
            </div>

            {/* Search and Actions Bar */}
            <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm mb-6">
                {/* Search and Role Selection Row */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center mb-4">
                    {/* Search */}
                    <div className="relative w-full">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" size={18} />
                        <input
                            type="text"
                            placeholder="Search by name, email, id, phone..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm"
                        />
                        {searchTerm && (
                            <button
                                onClick={() => setSearchTerm('')}
                                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    {/* Referrer Role Filter */}
                    {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN) && (
                        <div className="relative">
                            <select
                                value={filterRole}
                                onChange={(e) => setFilterRole(e.target.value)}
                                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm cursor-pointer appearance-none"
                            >
                                <option value="All">Referrer Role: All</option>
                                <option value="Agent">Role: Agents</option>
                                <option value="Admin">Role: Admins</option>
                                <option value="Super Admin">Role: Super Admins</option>
                            </select>
                            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                            </div>
                        </div>
                    )}
                </div>

                {/* Bottom Row: Dates and Buttons */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    {/* From Date */}
                    <div className="md:col-span-3">
                        <div className="relative">
                            <input
                                type="date"
                                placeholder="From Date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm text-gray-500"
                            />
                        </div>
                    </div>

                    {/* To Date */}
                    <div className="md:col-span-3">
                        <div className="relative">
                            <input
                                type="date"
                                placeholder="To Date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm text-gray-500"
                            />
                        </div>
                    </div>

                    {/* Buttons Row */}
                    <div className="md:col-span-6 flex justify-end gap-3">
                        <button
                            onClick={resetFilters}
                            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200 transition-all flex items-center gap-2 cursor-pointer"
                        >
                            <X size={16} />
                            Clear
                        </button>
                        <button
                            onClick={fetchAppliedStudents}
                            disabled={loading}
                            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                            Apply / Refresh
                        </button>
                    </div>
                </div>

                {/* Results Count */}
                <div className="mt-4 text-sm text-gray-600">
                    Showing <span className="font-semibold text-indigo-600">{filteredStudents.length}</span> of{' '}
                    <span className="font-semibold text-indigo-600">{students.length}</span> students
                </div>
            </div>

            {/* Loading State */}
            {loading && (
                <div className="flex justify-center items-center py-20">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
                </div>
            )}

            {/* Empty State */}
            {!loading && filteredStudents.length === 0 && (
                <div className="bg-white rounded-2xl shadow-md p-12 text-center border border-gray-300">
                    <div className="text-gray-400 mb-4">
                        <svg className="mx-auto h-16 w-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                        </svg>
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 mb-2">No Applied Students Found</h3>
                    <p className="text-gray-500">
                        {searchTerm ? 'Try adjusting your search terms' : 'No students have applied for programs yet'}
                    </p>
                </div>
            )}

            {/* Table */}
            {!loading && filteredStudents.length > 0 && (
                <div className="bg-white rounded-lg shadow overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">S.No.</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nationality</th>
                                    {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN) && (
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Recruitment Partner</th>
                                    )}
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider text-center">Applications</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Registered On</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredStudents.map((student, index) => (
                                    <tr key={student._id || student.id} className="hover:bg-gray-50">
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                            #{(pagination.page - 1) * pagination.limit + index + 1}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="text-sm font-medium text-gray-900">
                                                {student.firstName && student.lastName
                                                    ? `${student.firstName} ${student.lastName}`
                                                    : student.name || 'N/A'}
                                            </div>
                                            {student.uniqueId && (
                                                <Link
                                                    to={`/students/${student._id || student.id}`}
                                                    className="text-xs font-semibold text-indigo-600 mt-1 hover:text-indigo-900 hover:underline cursor-pointer inline-block"
                                                >
                                                    ID: {student.uniqueId}
                                                </Link>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="text-sm text-gray-900">{student.email || 'N/A'}</div>
                                            <div className="text-xs text-gray-500">{student.phone || student.mobile || 'N/A'}</div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                            {student.nationality || 'N/A'}
                                        </td>
                                        {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN) && (
                                            <>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div className="flex flex-col">
                                                        {student.referrerUniqueId && student.referrerUniqueId !== 'N/A' && (
                                                            student.referredByRole === 'Agent' ? (
                                                                <Link
                                                                    to={`/agents/view/${student.referrerObjectId || student.referredBy}`}
                                                                    className="text-xs font-semibold text-indigo-600 mb-1 hover:text-indigo-900 hover:underline"
                                                                >
                                                                    ID: {student.referrerUniqueId}
                                                                </Link>
                                                            ) : student.referredByRole === 'Super Admin' || student.referredByRole === 'Admin' ? (
                                                                <Link
                                                                    to={`/admins/view/${student.referrerObjectId || student.referredBy}`}
                                                                    className="text-xs font-semibold text-indigo-600 mb-1 hover:text-indigo-900 hover:underline"
                                                                >
                                                                    ID: {student.referrerUniqueId}
                                                                </Link>
                                                            ) : (
                                                                <span className="text-xs font-semibold text-indigo-600 mb-1">
                                                                    ID: {student.referrerUniqueId}
                                                                </span>
                                                            )
                                                        )}
                                                        <span className="text-sm font-medium text-gray-900">
                                                            {student.referredByName || 'N/A'}
                                                        </span>
                                                        {/* <span className="text-xs text-gray-400 font-medium">
                                                            {student.referredByRole !== 'N/A' ? student.referredByRole : 'N/A'}
                                                        </span> */}
                                                        {student.referrerEmail && student.referrerEmail !== 'N/A' && (
                                                            <span className="text-xs text-gray-500">
                                                                {student.referrerEmail}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                            </>
                                        )}
                                        <td className="px-6 py-4 whitespace-nowrap text-center">
                                            <div className="flex flex-col items-center justify-center gap-1.5">
                                                {student.applications && student.applications.length > 0 ? (
                                                    <span className="text-xs font-semibold text-gray-600 bg-gray-100 px-2.5 py-1 rounded-md">
                                                        {student.applications.length} {student.applications.length === 1 ? 'Application' : 'Applications'}
                                                    </span>
                                                ) : (
                                                    <span className="text-xs font-semibold text-gray-500">N/A</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                            {student.createdAt ? new Date(student.createdAt).toLocaleDateString() : 'N/A'}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                                            <div className="flex items-center gap-3">
                                                <button
                                                    onClick={() => navigate(`/student-applications/${student._id || student.id}`)}
                                                    className="text-green-600 hover:text-green-900 transition-colors cursor-pointer"
                                                    title="View Details"
                                                >
                                                    <Eye size={18} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination */}
                    <div className="bg-gray-50 px-4 py-3 border-t border-gray-200 sm:px-6">
                        <div className="flex items-center justify-between">
                            <div className="text-sm text-gray-700">
                                Showing <span className="font-medium">{filteredStudents.length}</span> of <span className="font-medium">{students.length}</span> students
                            </div>
                            <div className="flex gap-2">
                                {/* Add pagination controls here if implemented in state */}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AppliedStudents;
