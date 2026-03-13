import React, { useState, useEffect } from 'react';
import { Search, PlusCircle, Eye, RefreshCw, Mail, GraduationCap, X, User } from 'lucide-react';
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

    const fetchPendingStudents = async () => {
        try {
            setLoading(true);
            const queryParams = new URLSearchParams(location.search);
            const mine = queryParams.get('mine');
            const response = await applicationService.getPendingStudents({ mine: mine || undefined });
            setStudents(response.data || []);
        } catch (error) {
            console.error('Error fetching pending students:', error);
            showError("Failed to load eligible students");
        } finally {
            setLoading(false);
        }
    };

    const filteredStudents = students.filter(student =>
        (student.firstName + ' ' + student.lastName).toLowerCase().includes(searchTerm.toLowerCase()) ||
        student.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        student.passportNumber?.toLowerCase().includes(searchTerm.toLowerCase())
    );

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
                        />
                    </div>
                </div>
            </div>

            {/* Content Display */}
            <div className="bg-white rounded-lg shadow border border-gray-100 overflow-hidden">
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
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Registered On</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {filteredStudents.length > 0 ? (
                                filteredStudents.map((student, index) => (
                                    <tr key={student._id || student.id} className="hover:bg-gray-50">
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                            #{index + 1}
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
                                        {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN) && (
                                            <td className="px-6 py-4 whitespace-nowrap">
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
                                                    <span className="text-sm font-medium text-gray-900">
                                                        {student.referredByName || 'N/A'}
                                                    </span>
                                                    {student.referrerEmail && student.referrerEmail !== 'N/A' && (
                                                        <span className="text-xs text-gray-500">
                                                            {student.referrerEmail}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                        )}
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                            {student.createdAt ? new Date(student.createdAt).toLocaleDateString() : 'N/A'}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                                            <div className="flex items-center gap-3">
                                                <button
                                                    onClick={() => navigate(`/search-and-apply?studentId=${student._id}`)}
                                                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white rounded-lg text-xs font-bold uppercase transition-all"
                                                    title="Select Program"
                                                >
                                                    <PlusCircle size={14} />
                                                    Apply
                                                </button>
                                                <button
                                                    onClick={() => navigate(`/students/${student._id}`)}
                                                    className="text-gray-400 hover:text-blue-600 transition-colors cursor-pointer"
                                                    title="View Details"
                                                >
                                                    <Eye size={18} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={7} className="px-6 py-12 text-center text-gray-500">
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
            </div>
        </div>
    );
};

export default PendingStudents;
