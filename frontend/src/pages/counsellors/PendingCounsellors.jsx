import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import counsellorService from '../../services/counsellorService';
import {
    ShieldCheck, Search, Loader2
} from 'lucide-react';
import { useToast } from '../../components/ui/toast';
import PageHeader from '../../components/layout/PageHeader';

const PendingCounsellors = () => {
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

    const [searchTerm, setSearchTerm] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');

    const fetchCounsellors = async (page = 1) => {
        try {
            setLoading(true);
            const data = await counsellorService.getCounsellors({
                page,
                limit: pagination.limit,
                search: debouncedSearch,
                status: 'pending',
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
            setError('Failed to fetch pending counsellors');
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
    }, [debouncedSearch]);

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= pagination.totalPages) {
            fetchCounsellors(newPage);
        }
    };

    if (loading && counsellors.length === 0) {
        return (
            <div className="p-6 flex justify-center items-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-violet-600"></div>
            </div>
        );
    }

    return (
        <div className="p-6">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Pending Counsellors' }
                ]}
            />

            <div className="flex justify-between items-center mb-6">
                <h1 className="text-2xl font-bold text-gray-800">Pending Counsellors</h1>
            </div>

            {error && (
                <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
                    {error}
                </div>
            )}

            <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm mb-6 flex flex-col md:flex-row gap-4 items-center">
                <div className="relative flex-1 w-full">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                        type="text"
                        placeholder="Search pending counsellors..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500 focus:bg-white transition-all text-sm"
                    />
                </div>
                <div className="px-4 py-2 bg-yellow-50 text-yellow-700 border border-yellow-200 rounded-lg text-sm font-semibold">
                    Status: Pending Approval
                </div>
            </div>

            <div className="bg-white rounded-lg shadow overflow-hidden">
                {counsellors.length > 0 ? (
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Applied Date</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Counsellor Name</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Company</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Location</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {counsellors.map((counsellor) => (
                                    <tr key={counsellor._id} className="hover:bg-gray-50">
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                            {new Date(counsellor.createdAt).toLocaleDateString()}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="text-sm font-medium text-gray-900">
                                                {counsellor.firstName} {counsellor.lastName}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="text-sm text-gray-900">{counsellor.companyName}</div>
                                            <div className="text-xs text-gray-500">{counsellor.companyType}</div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="text-sm text-gray-900">{counsellor.email}</div>
                                            <div className="text-xs text-gray-500">{counsellor.phone}</div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                            {counsellor.city}, {counsellor.state}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                                            <button
                                                onClick={() => navigate(`/counsellors/view/${counsellor._id}`)}
                                                className="text-white bg-violet-600 hover:bg-violet-700 px-3 py-1 rounded-md text-xs transition-colors"
                                            >
                                                Review Application
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="p-12 text-center bg-white">
                        <div className="text-gray-300 text-6xl mb-4 flex justify-center">
                            <ShieldCheck size={64} />
                        </div>
                        <h3 className="text-xl font-semibold text-gray-700 mb-2">No Pending Applications</h3>
                        <p className="text-gray-500 font-medium">
                            There are no counsellor applications waiting for approval.
                        </p>
                    </div>
                )}

                <div className="bg-gray-50 px-4 py-3 border-t border-gray-200 sm:px-6">
                    <div className="flex items-center justify-between">
                        <div className="text-sm text-gray-700">
                            Showing <span className="font-medium">{pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}</span> to <span className="font-medium">{Math.min(pagination.page * pagination.limit, pagination.total)}</span> of <span className="font-medium">{pagination.total}</span> results
                        </div>
                        <div className="flex space-x-2">
                            <button onClick={() => handlePageChange(pagination.page - 1)} disabled={pagination.page === 1} className={`px-3 py-1 border border-gray-300 rounded text-sm text-gray-700 ${pagination.page === 1 ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-50 cursor-pointer'}`}>Previous</button>
                            <button onClick={() => handlePageChange(pagination.page + 1)} disabled={pagination.page === pagination.totalPages} className={`px-3 py-1 border border-gray-300 rounded text-sm text-gray-700 ${pagination.page === pagination.totalPages ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-50 cursor-pointer'}`}>Next</button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PendingCounsellors;
