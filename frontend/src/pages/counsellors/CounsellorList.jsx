import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import counsellorService from '../../services/counsellorService';
import {
    Building, Globe, Check, Save, Loader2, Shield, Search, Star, ShieldAlert, ShieldCheck, Plus, ChevronRight, Mail, Phone, Lock, Unlock, Settings
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../../components/ui/alert-dialog';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '../../components/ui/dialog';
import { useToast } from '../../components/ui/toast';

const CounsellorList = () => {
    const toast = useToast();
    const navigate = useNavigate();
    const [counsellors, setCounsellors] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0,
    });

    // Modal state
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState('add'); // 'add' or 'edit'
    const [currentCounsellor, setCurrentCounsellor] = useState(null);
    const [formData, setFormData] = useState({
        firstName: '',
        lastName: '',
        email: '',
        password: '',
        phone: '',
        companyName: '',
        companyType: '',
        city: '',
        state: '',
        country: 'India',
        status: 'active',
    });
    const [formError, setFormError] = useState('');
    const [formLoading, setFormLoading] = useState(false);

    // Delete confirmation state
    const [deleteConfirm, setDeleteConfirm] = useState(null);

    // Access Assignment Modal State
    const [accessModal, setAccessModal] = useState({
        isOpen: false,
        counsellor: null
    });

    // Permissions Confirmation State
    const [permissionConfirm, setPermissionConfirm] = useState(null);

    // Filter state
    const [searchTerm, setSearchTerm] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('approved');

    const fetchCounsellors = async (page = 1) => {
        try {
            setLoading(true);
            const data = await counsellorService.getCounsellors({
                page,
                limit: pagination.limit,
                search: debouncedSearch,
                status: statusFilter === 'all' ? '' : statusFilter,
            });
            setCounsellors(data.data || []);
            setPagination({
                ...pagination,
                page: data.pagination?.page || page,
                total: data.pagination?.total || 0,
                totalPages: data.pagination?.totalPages || 0,
            });
            setError(null);
        } catch (err) {
            setError('Failed to fetch counsellors');
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchTerm);
        }, 500);
        return () => clearTimeout(timer);
    }, [searchTerm]);

    useEffect(() => {
        fetchCounsellors(1);
    }, [debouncedSearch, statusFilter]);

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= pagination.totalPages) {
            fetchCounsellors(newPage);
        }
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setCurrentCounsellor(null);
        setFormData({
            firstName: '',
            lastName: '',
            email: '',
            password: '',
            phone: '',
            companyName: '',
            companyType: '',
            city: '',
            state: '',
            country: 'India',
            status: 'active',
        });
        setFormError('');
    };

    const handleFormChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value,
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError('');
        setFormLoading(true);

        try {
            if (modalMode === 'add') {
                await counsellorService.createCounsellor(formData);
                toast.success('Counsellor created successfully');
            } else {
                await counsellorService.updateCounsellor(currentCounsellor._id, formData);
                toast.success('Counsellor updated successfully');
            }
            closeModal();
            fetchCounsellors(pagination.page);
        } catch (err) {
            const errorMessage = err.response?.data?.message || 'Operation failed';
            setFormError(errorMessage);
            toast.error(errorMessage);
        } finally {
            setFormLoading(false);
        }
    };

    const handleTogglePermission = async () => {
        if (!permissionConfirm) return;
        const { id, canLogin, firstName } = permissionConfirm;
        try {
            await counsellorService.toggleLoginPermission(id, canLogin);
            toast.success(`Login permission ${canLogin ? 'enabled' : 'disabled'} successfully for ${firstName}`);
            setPermissionConfirm(null);
            fetchCounsellors(pagination.page);
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to update permission');
        }
    };

    const handleDelete = async () => {
        if (!deleteConfirm) return;

        try {
            await counsellorService.deleteCounsellor(deleteConfirm._id);
            toast.success(`Counsellor "${deleteConfirm.companyName}" deleted successfully`);
            setDeleteConfirm(null);
            fetchCounsellors(pagination.page);
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to delete counsellor');
            setDeleteConfirm(null);
        }
    };

    if (loading && counsellors.length === 0) {
        return (
            <div className="p-4 sm:p-6 flex justify-center items-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-violet-600"></div>
            </div>
        );
    }

    return (
        <div className="p-4 sm:p-6">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Counsellors List' }
                ]}
            />

            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-6">
                <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Counsellors</h1>
                <button
                    onClick={() => navigate('/counsellors/create')}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 bg-violet-600 hover:bg-violet-700 text-white font-medium rounded-xl transition duration-200 cursor-pointer shadow-lg shadow-violet-100"
                >
                    <Plus size={18} />
                    <span>Add New Counsellor</span>
                </button>
            </div>

            {error && (
                <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
                    {error}
                </div>
            )}

            {/* Filter Bar */}
            <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm mb-6 flex flex-col sm:flex-row gap-3 sm:items-center">
                <div className="relative flex-1 w-full">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                        type="text"
                        placeholder="Search counsellors by name, email, company or city..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500 focus:bg-white transition-all text-sm"
                    />
                </div>
                <div className="flex items-center gap-3 w-full sm:w-auto">
                    <span className="text-sm font-bold text-gray-500 whitespace-nowrap">Status:</span>
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="flex-1 sm:flex-none px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500 transition-all text-sm font-semibold text-gray-700 sm:min-w-37.5"
                    >
                        <option value="all">All Status</option>
                        <option value="approved">Approved</option>
                        <option value="pending">Pending</option>
                        <option value="declined">Declined</option>
                    </select>
                </div>
            </div>

            <div className="bg-white rounded-lg shadow overflow-hidden">
                {counsellors.length > 0 ? (
                    <div className="overflow-x-auto">
                        <table className="min-w-180 w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th className="px-4 sm:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">Counsellor ID</th>
                                    <th className="px-4 sm:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Profile</th>
                                    <th className="px-4 sm:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact</th>
                                    <th className="px-4 sm:px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider text-center">Permission</th>
                                    <th className="px-4 sm:px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider text-center">Assign</th>
                                    <th className="px-4 sm:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {counsellors.map((counsellor, index) => (
                                    <tr key={counsellor._id} className="hover:bg-gray-50">
                                        <td className="px-4 sm:px-6 py-4 whitespace-nowrap text-sm font-bold text-violet-600">
                                            <span className="text-gray-400 text-xs font-medium">#{(pagination.page - 1) * pagination.limit + index + 1}</span>
                                            <div className="font-bold">
                                                {counsellor.uniqueId ? (
                                                    <Link to={`/counsellors/view/${counsellor._id}`} className="text-violet-600 hover:text-violet-800 transition-colors">
                                                        {counsellor.uniqueId}
                                                    </Link>
                                                ) : (
                                                    '-'
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-4 sm:px-6 py-4 whitespace-nowrap">
                                            <div className="flex flex-col gap-1">
                                                <div className="text-sm font-bold text-gray-900 max-w-35 truncate">
                                                    {counsellor.fullName || `${counsellor.firstName || ''} ${counsellor.lastName || ''}`}
                                                </div>
                                                <div className="text-xs font-semibold text-violet-600 bg-violet-50 px-2 py-0.5 rounded w-fit capitalize max-w-35 truncate">
                                                    {counsellor.companyName}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 sm:px-6 py-4">
                                            <div className="flex flex-col gap-1">
                                                <div className="flex items-center gap-1.5 text-sm text-gray-700 max-w-45 truncate">
                                                    <Mail size={14} className="text-gray-400 shrink-0" />
                                                    <span className="truncate">{counsellor.email}</span>
                                                </div>
                                                <div className="flex items-center gap-1.5 text-sm text-gray-700">
                                                    <Phone size={14} className="text-gray-400 shrink-0" />
                                                    {counsellor.countryCode || ''} {counsellor.phone}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 sm:px-6 py-4 whitespace-nowrap text-center">
                                            <button
                                                onClick={() => setPermissionConfirm({
                                                    id: counsellor._id,
                                                    canLogin: !(counsellor.canLogin !== false),
                                                    firstName: counsellor.firstName,
                                                    lastName: counsellor.lastName
                                                })}
                                                className={`cursor-pointer p-2 rounded-lg transition-all border ${counsellor.canLogin === false
                                                    ? 'bg-red-50 text-red-600 border-red-100 ring-offset-2 focus:ring-2 focus:ring-red-200'
                                                    : 'bg-green-50 text-green-600 border-green-100 ring-offset-2 focus:ring-2 focus:ring-green-200'
                                                    }`}
                                                title={counsellor.canLogin === false ? "Enable Login Access" : "Disable Login Access"}
                                            >
                                                {counsellor.canLogin === false ? <Lock size={16} /> : <Unlock size={16} />}
                                            </button>
                                        </td>
                                        <td className="px-4 sm:px-6 py-4 whitespace-nowrap text-center">
                                            <button
                                                onClick={() => navigate(`/counsellors/assign/${counsellor._id}`)}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-violet-50 text-violet-600 hover:bg-violet-100 rounded-lg transition-all border border-violet-100 cursor-pointer shadow-sm group"
                                                title="Assign Department/Agent"
                                            >
                                                <Settings size={14} className="group-hover:rotate-45 transition-transform" />
                                                <span className="text-xs font-bold whitespace-nowrap">Assign</span>
                                            </button>
                                        </td>

                                        <td className="px-4 sm:px-6 py-4 whitespace-nowrap text-sm font-medium">
                                            <div className="flex space-x-3">
                                                <button
                                                    onClick={() => navigate(`/counsellors/view/${counsellor._id}`)}
                                                    className="text-green-600 hover:text-green-900 cursor-pointer"
                                                    title="View Details"
                                                >
                                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                                    </svg>
                                                </button>
                                                <button
                                                    onClick={() => setDeleteConfirm(counsellor)}
                                                    className="text-red-600 hover:text-red-900 cursor-pointer"
                                                    title="Delete Counsellor"
                                                >
                                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                    </svg>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="p-12 text-center bg-white">
                        <div className="text-gray-300 text-6xl mb-4 flex justify-center">
                            <Building size={64} />
                        </div>
                        <h3 className="text-xl font-semibold text-gray-700 mb-2">No Counsellors Found</h3>
                        <p className="text-gray-500 mb-6 font-medium">
                            Start by adding your first counsellor to the system.
                        </p>
                        <button
                            onClick={() => navigate('/counsellors/create')}
                            className="bg-violet-600 text-white px-6 py-3 rounded-xl hover:bg-violet-700 transition-all font-bold shadow-lg shadow-violet-200"
                        >
                            Add First Counsellor
                        </button>
                    </div>
                )}

                {/* Pagination */}
                <div className="bg-gray-50 px-4 py-3 border-t border-gray-200 sm:px-6">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="text-sm text-gray-700">
                            Showing <span className="font-medium">{pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}</span> to <span className="font-medium">{Math.min(pagination.page * pagination.limit, pagination.total)}</span> of <span className="font-medium">{pagination.total}</span> results
                        </div>
                        <div className="flex gap-2">
                            <button onClick={() => handlePageChange(pagination.page - 1)} disabled={pagination.page === 1} className={`flex-1 sm:flex-none px-3 py-1.5 border border-gray-300 rounded text-sm text-gray-700 ${pagination.page === 1 ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-50 cursor-pointer'}`}>Previous</button>
                            <button onClick={() => handlePageChange(pagination.page + 1)} disabled={pagination.page === pagination.totalPages} className={`flex-1 sm:flex-none px-3 py-1.5 border border-gray-300 rounded text-sm text-gray-700 ${pagination.page === pagination.totalPages ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-50 cursor-pointer'}`}>Next</button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Permission Dialog */}
            <AlertDialog open={!!permissionConfirm} onOpenChange={() => setPermissionConfirm(null)}>
                <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-md bg-white border-none shadow-2xl rounded-2xl p-0 overflow-hidden">
                    <div className={`h-2 w-full ${permissionConfirm?.canLogin ? 'bg-emerald-500' : 'bg-red-500'}`} />
                    <div className="p-6">
                        <AlertDialogHeader>
                            <div className="flex items-center gap-3 mb-4">
                                <div className={`p-2 rounded-xl ${permissionConfirm?.canLogin ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                                    {permissionConfirm?.canLogin ? <Unlock size={20} /> : <Lock size={20} />}
                                </div>
                                <AlertDialogTitle className="text-xl font-bold text-gray-900">
                                    {permissionConfirm?.canLogin ? 'Enable Login Access?' : 'Disable Login Access?'}
                                </AlertDialogTitle>
                            </div>
                             <AlertDialogDescription className="text-gray-600 text-sm leading-relaxed">
                                Are you sure you want to <strong>{permissionConfirm?.canLogin ? 'enable' : 'disable'}</strong> login access for{' '}
                                <span className="text-gray-900 font-bold">{permissionConfirm?.fullName || `${permissionConfirm?.firstName || ''} ${permissionConfirm?.lastName || ''}`}</span>?
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter className="mt-6 flex flex-col-reverse sm:flex-row gap-3">
                            <AlertDialogCancel className="flex-1 rounded-xl border-gray-200 text-gray-600 font-bold hover:bg-gray-50 m-0">Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleTogglePermission} className={`flex-1 rounded-xl text-white font-bold m-0 ${permissionConfirm?.canLogin ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'}`}>
                                {permissionConfirm?.canLogin ? 'Enable Access' : 'Disable Access'}
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </div>
                </AlertDialogContent>
            </AlertDialog>

            {/* Delete Confirmation */}
            <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
                <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete the counsellor <strong>{deleteConfirm?.companyName}</strong> and their associated account.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="flex-col-reverse sm:flex-row">
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700 focus:ring-red-500">Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default CounsellorList;
