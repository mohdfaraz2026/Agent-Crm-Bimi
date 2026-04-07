import React, { useState, useEffect } from 'react';
import { Search, X, RefreshCw, Eye, ChevronDown, ChevronUp } from 'lucide-react';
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
    const [expandedRows, setExpandedRows] = useState(new Set());
    const isFrontendMultipleUniversityEnabled =
        String(import.meta.env.VITE_MULTIPLE_UNIVERSITY || "").trim().toLowerCase() === "true";
    const [isBackendMultipleUniversityEnabled, setIsBackendMultipleUniversityEnabled] = useState(false);

    // Fetch applied students on component mount or location change
    useEffect(() => {
        fetchAppliedStudents();
    }, [location.search]);

    const fetchAppliedStudents = async (page = pagination.page, limit = pagination.limit) => {
        try {
            setLoading(true);
            const queryParams = new URLSearchParams(location.search);
            const mine = queryParams.get('mine');

            const params = {
                page,
                limit,
                mine: mine || undefined,
                search: searchTerm,
                role: filterRole,
                startDate,
                endDate
            };

            const response = await applicationService.getAppliedStudents(params);
            if (typeof response?.featureFlags?.multipleUniversity === 'boolean') {
                setIsBackendMultipleUniversityEnabled(response.featureFlags.multipleUniversity);
            }
            
            // Handle the standardized paginated response format
            if (response.data && response.pagination) {
                setStudents(response.data || []);
                setPagination({
                    page: response.pagination.page,
                    limit: response.pagination.limit,
                    totalItems: response.pagination.total,
                    totalPages: response.pagination.totalPages,
                });
            } else {
                setStudents(response.data || []);
                setPagination(prev => ({
                    ...prev,
                    totalItems: response.data?.length || 0,
                    totalPages: 1
                }));
            }
        } catch (err) {
            console.error('Error fetching applied students:', err);
            toast.error(err.response?.data?.message || 'Failed to fetch applied students');
        } finally {
            setLoading(false);
        }
    };

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= pagination.totalPages) {
            fetchAppliedStudents(newPage, pagination.limit);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    const handleLimitChange = (newLimit) => {
        const limit = parseInt(newLimit);
        setPagination(prev => ({ ...prev, limit, page: 1 }));
        fetchAppliedStudents(1, limit);
    };

    // Server-side filtering is now used, so we use 'students' directly
    const displayedStudents = students;
    const shouldShowApplicationsColumn = isFrontendMultipleUniversityEnabled || isBackendMultipleUniversityEnabled;

    const resetFilters = () => {
        setSearchTerm('');
        setFilterRole('All');
        setStartDate('');
        setEndDate('');
        fetchAppliedStudents();
    };

    const toggleRow = (rowId) => {
        setExpandedRows((prev) => {
            const next = new Set(prev);
            if (next.has(rowId)) next.delete(rowId);
            else next.add(rowId);
            return next;
        });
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

                {/* Results Count and Dropdown */}
                <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="text-sm text-gray-600">
                        Showing <span className="font-bold text-gray-900">{pagination.totalItems === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}</span> to <span className="font-bold text-gray-900">{Math.min(pagination.page * pagination.limit, pagination.totalItems)}</span> of <span className="font-bold text-gray-900">{pagination.totalItems}</span> students
                    </div>
                </div>
            </div>

            {/* Loading State */}
            {loading && (
                <div className="flex justify-center items-center py-20">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
                </div>
            )}

            {/* Empty State */}
            {!loading && displayedStudents.length === 0 && (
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
            {!loading && displayedStudents.length > 0 && (
                <div className="bg-white rounded-lg shadow overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th className="px-4 py-3 text-center w-10"></th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">S.No.</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nationality</th>
                                    {shouldShowApplicationsColumn && (
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider text-center">Applications</th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {displayedStudents.map((student, index) => (
                                    <React.Fragment key={student._id || student.id}>
                                        <tr className={`hover:bg-gray-50 transition-colors ${expandedRows.has(student._id || student.id) ? 'bg-blue-50/20' : ''}`}>
                                            <td className="px-4 py-4 text-center">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleRow(student._id || student.id)}
                                                    className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 hover:text-blue-600 transition-all cursor-pointer"
                                                    aria-label={expandedRows.has(student._id || student.id) ? 'Collapse row' : 'Expand row'}
                                                >
                                                    {expandedRows.has(student._id || student.id) ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                                                </button>
                                            </td>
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
                                            {shouldShowApplicationsColumn && (
                                                <td className="px-6 py-4 whitespace-nowrap text-center">
                                                    {student.applications && student.applications.length > 0 ? (
                                                        <span className="text-xs font-semibold text-gray-600 bg-gray-100 px-2.5 py-1 rounded-md">
                                                            {student.applications.length} {student.applications.length === 1 ? 'Application' : 'Applications'}
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs font-semibold text-gray-500">N/A</span>
                                                    )}
                                                </td>
                                            )}
                                        </tr>
                                        {expandedRows.has(student._id || student.id) && (
                                            <tr className="bg-slate-50/60 border-t border-slate-100">
                                                <td colSpan={shouldShowApplicationsColumn ? 6 : 5} className="px-4 sm:px-6 py-5">
                                                    <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
                                                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                                                            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                                                                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Registered On</p>
                                                                <p className="text-sm font-semibold text-gray-800">{student.createdAt ? new Date(student.createdAt).toLocaleDateString() : 'N/A'}</p>
                                                            </div>
                                                            {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN) && (
                                                                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                                                                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Recruitment Partner</p>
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
                                                                        <span className="text-sm font-semibold text-gray-900">
                                                                            {student.referredByName || 'N/A'}
                                                                        </span>
                                                                        {student.referrerEmail && student.referrerEmail !== 'N/A' && (
                                                                            <span className="text-xs text-gray-500 mt-0.5">
                                                                                {student.referrerEmail}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                        <div className="mt-4 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-2">
                                                            <button
                                                                onClick={() => navigate(`/student-applications/${student._id || student.id}`)}
                                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50 text-xs font-semibold transition-colors"
                                                                title="View Details"
                                                            >
                                                                <Eye size={14} />
                                                                View Applications
                                                            </button>
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination Area */}
                    <div className="bg-gray-50 px-4 py-4 border-t border-gray-200 sm:px-6 rounded-b-xl">
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                            <div className="flex flex-col sm:flex-row items-center gap-4 order-2 sm:order-1">
                                <div className="text-sm text-gray-600 font-medium whitespace-nowrap">
                                    Showing <span className="text-gray-900 font-bold">{pagination.totalItems === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}</span> to <span className="text-gray-900 font-bold">{Math.min(pagination.page * pagination.limit, pagination.totalItems)}</span> of <span className="text-gray-900 font-bold">{pagination.totalItems}</span> students
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs text-gray-400 font-bold uppercase tracking-wider">Per Page:</span>
                                    <select
                                        value={pagination.limit}
                                        onChange={(e) => handleLimitChange(e.target.value)}
                                        className="bg-white border border-gray-200 rounded-lg text-xs font-bold py-1 px-2.5 outline-none focus:ring-2 focus:ring-blue-500/20 transition-all cursor-pointer shadow-sm text-gray-700"
                                    >
                                        <option value={10}>10</option>
                                        <option value={25}>25</option>
                                        <option value={50}>50</option>
                                        <option value={100}>100</option>
                                    </select>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 order-1 sm:order-2">
                                <button
                                    onClick={() => handlePageChange(pagination.page - 1)}
                                    disabled={pagination.page === 1}
                                    className={`px-4 py-2 border border-gray-300 rounded-xl text-sm font-bold transition-all ${pagination.page === 1
                                        ? 'bg-gray-50 text-gray-400 cursor-not-allowed border-gray-200'
                                        : 'bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400 cursor-pointer shadow-sm'
                                        }`}
                                >
                                    Previous
                                </button>

                                <div className="flex items-center gap-1.5">
                                    {(() => {
                                        const pages = [];
                                        const totalPages = pagination.totalPages;
                                        const currentPage = pagination.page;

                                        if (totalPages > 0) {
                                            pages.push(
                                                <button
                                                    key={1}
                                                    onClick={() => handlePageChange(1)}
                                                    className={`w-9 h-9 border rounded-xl text-sm font-bold transition-all ${currentPage === 1
                                                        ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-100'
                                                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'
                                                        }`}
                                                >
                                                    1
                                                </button>
                                            );
                                        }

                                        if (currentPage > 3) {
                                            pages.push(<span key="dots-1" className="px-1 text-gray-400 font-bold">...</span>);
                                        }

                                        for (let i = Math.max(2, currentPage - 1); i <= Math.min(totalPages - 1, currentPage + 1); i++) {
                                            pages.push(
                                                <button
                                                    key={i}
                                                    onClick={() => handlePageChange(i)}
                                                    className={`w-9 h-9 border rounded-xl text-sm font-bold transition-all ${currentPage === i
                                                        ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-100'
                                                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'
                                                        }`}
                                                >
                                                    {i}
                                                </button>
                                            );
                                        }

                                        if (currentPage < totalPages - 2) {
                                            pages.push(<span key="dots-2" className="px-1 text-gray-400 font-bold">...</span>);
                                        }

                                        if (totalPages > 1) {
                                            pages.push(
                                                <button
                                                    key={totalPages}
                                                    onClick={() => handlePageChange(totalPages)}
                                                    className={`w-9 h-9 border rounded-xl text-sm font-bold transition-all ${currentPage === totalPages
                                                        ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-100'
                                                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'
                                                        }`}
                                                >
                                                    {totalPages}
                                                </button>
                                            );
                                        }

                                        return pages;
                                    })()}
                                </div>

                                <button
                                    onClick={() => handlePageChange(pagination.page + 1)}
                                    disabled={pagination.page === pagination.totalPages}
                                    className={`px-4 py-2 border border-gray-300 rounded-xl text-sm font-bold transition-all ${pagination.page === pagination.totalPages
                                        ? 'bg-gray-50 text-gray-400 cursor-not-allowed border-gray-200'
                                        : 'bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400 cursor-pointer shadow-sm'
                                        }`}
                                >
                                    Next
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AppliedStudents;
