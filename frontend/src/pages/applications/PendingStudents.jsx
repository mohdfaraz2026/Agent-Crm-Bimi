import React, { useState, useEffect } from 'react';
import { Search, PlusCircle, Eye, RefreshCw, X, User, ChevronDown, ChevronUp } from 'lucide-react';
import { useNavigate, Link, useLocation, useSearchParams } from 'react-router-dom';
import PageHeader from '../../components/layout/PageHeader';
import applicationService from '../../services/applicationService';
import { useToast } from '../../components/ui/toast';
import { ROLES } from '../../utils/constants';
import { useSelector } from 'react-redux';

const PendingStudents = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const { error: showError } = useToast();
    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 10,
        totalItems: 0,
        totalPages: 0,
    });
    const [expandedRows, setExpandedRows] = useState(new Set());
    const { user } = useSelector(state => state.auth);

    useEffect(() => {
        fetchPendingStudents();
    }, [location.search]);

    // Auto-navigate to program selection if studentId is in URL (for adding multiple applications)
    const studentIdParam = searchParams.get('studentId');
    useEffect(() => {
        if (studentIdParam) {
            // Directly navigate to search and apply
            navigate(`/search-and-apply`);
        }
    }, [studentIdParam, navigate]);

    const fetchPendingStudents = async (page = pagination.page, limit = pagination.limit) => {
        try {
            setLoading(true);
            const queryParams = new URLSearchParams(location.search);
            const mine = queryParams.get('mine');
            
            const params = {
                page,
                limit,
                mine: mine || undefined,
                search: searchTerm
            };

            const response = await applicationService.getPendingStudents(params);
            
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
        } catch (error) {
            console.error('Error fetching pending students:', error);
            showError("Failed to load eligible students");
        } finally {
            setLoading(false);
        }
    };

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= pagination.totalPages) {
            fetchPendingStudents(newPage, pagination.limit);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    const handleLimitChange = (newLimit) => {
        const limit = parseInt(newLimit);
        setPagination(prev => ({ ...prev, limit, page: 1 }));
        fetchPendingStudents(1, limit);
    };

    const toggleRow = (rowId) => {
        setExpandedRows((prev) => {
            const next = new Set(prev);
            if (next.has(rowId)) next.delete(rowId);
            else next.add(rowId);
            return next;
        });
    };

    // Server-side filtering is now used, so we use 'students' directly
    const displayedStudents = students;

    if (loading) {
        return (
            <div className="flex justify-center items-center py-20">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    return (
        <div className="p-6">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Students', link: '/students' },
                    { label: new URLSearchParams(location.search).get('mine') === 'true' ? 'My Pending Students' : 'All Pending Students' }
                ]}
            />
            {/* Header Section */}
            <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-6">
                <div className="flex items-center space-x-3">
                    <h1 className="text-2xl font-bold text-gray-800">
                        {new URLSearchParams(location.search).get('mine') === 'true' ? 'My Pending Students' : 'All Pending Students'}
                    </h1>
                </div>

                <div className="flex items-center space-x-3">
                    <button
                        onClick={fetchPendingStudents}
                        className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200 transition-all flex items-center gap-2 cursor-pointer"
                        title="Refresh Data"
                    >
                        <RefreshCw size={16} />
                        Refresh
                    </button>
                </div>
            </div>

            {/* Search */}
            <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm mb-6">
                <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
                    <div className="relative flex-1 w-full md:w-auto">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" size={18} />
                        <input
                            type="text"
                            placeholder="Search student by name, email or passport..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm"
                            onKeyDown={(e) => e.key === 'Enter' && fetchPendingStudents(1, pagination.limit)}
                        />
                        {searchTerm && (
                            <button
                                onClick={() => { setSearchTerm(''); fetchPendingStudents(1, pagination.limit); }}
                                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={() => fetchPendingStudents(1, pagination.limit)}
                            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-all flex items-center gap-2 cursor-pointer shadow-sm"
                        >
                            <Search size={16} />
                            Search
                        </button>
                    </div>
                </div>
            </div>

            {/* Content Display */}
            <div className="bg-white rounded-lg shadow border border-gray-100 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                            <tr>
                                <th className="px-4 py-3 text-center w-10"></th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">S.No.</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nationality</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {displayedStudents.length > 0 ? (
                                displayedStudents.map((student, index) => (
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
                                                    {student.firstName} {student.lastName}
                                                </div>
                                                {student.uniqueId ? (
                                                    <Link
                                                        to={`/students/${student._id}`}
                                                        className="text-xs font-semibold text-blue-600 mt-1 hover:text-blue-900 hover:underline cursor-pointer inline-block"
                                                    >
                                                        ID: {student.uniqueId}
                                                    </Link>
                                                ) : (
                                                    <span className="text-[10px] text-gray-400 font-bold uppercase">
                                                        ID: {student._id?.toString().slice(-8).toUpperCase()}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <div className="text-sm text-gray-900">{student.email || 'N/A'}</div>
                                                <div className="text-xs text-gray-500">{student.phone || 'N/A'}</div>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                {student.nationality || 'N/A'}
                                            </td>
                                        </tr>
                                        {expandedRows.has(student._id || student.id) && (
                                            <tr className="bg-slate-50/60 border-t border-slate-100">
                                                <td colSpan="5" className="px-4 sm:px-6 py-5">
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
                                                                            <Link
                                                                                to={student.referredByRole === 'Agent'
                                                                                    ? `/agents/view/${student.referrerObjectId || student.referredBy}`
                                                                                    : `/admins/view/${student.referrerObjectId || student.referredBy}`
                                                                                }
                                                                                className="text-xs font-semibold text-blue-600 mb-1 hover:text-blue-900 hover:underline"
                                                                            >
                                                                                ID: {student.referrerUniqueId}
                                                                            </Link>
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
                                                                onClick={() => navigate(`/search-and-apply?studentId=${student._id}`)}
                                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-blue-200 bg-white text-blue-700 hover:bg-blue-50 text-xs font-semibold transition-colors"
                                                                title="Select Program"
                                                            >
                                                                <PlusCircle size={14} />
                                                                Apply
                                                            </button>
                                                            <button
                                                                onClick={() => navigate(`/students/${student._id}`)}
                                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 text-xs font-semibold transition-colors"
                                                                title="View Details"
                                                            >
                                                                <Eye size={14} />
                                                                View
                                                            </button>
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                                        <div className="flex flex-col items-center">
                                            <User className="w-12 h-12 text-gray-200 mb-4" />
                                            <p className="text-lg font-bold text-gray-900">No Eligible Students Found</p>
                                            <p className="text-sm text-gray-400 mt-1">
                                                {searchTerm ? 'Try adjusting your search criteria' : 'All students have already applied or profile is incomplete'}
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            )}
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
        </div>
    );
};

export default PendingStudents;
