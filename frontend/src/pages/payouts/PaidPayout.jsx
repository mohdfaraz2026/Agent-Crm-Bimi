import React, { useState, useEffect, useCallback } from 'react';
import { useSelector } from 'react-redux';
import {
    FiRefreshCw, FiDollarSign, FiUser, FiChevronDown, FiChevronUp,
    FiPrinter, FiCheckCircle, FiTrendingUp, FiExternalLink, FiFile,
    FiSearch, FiX
} from 'react-icons/fi';
import { useToast } from '../../components/ui/toast';
import PageHeader from '../../components/layout/PageHeader';
import commissionPayoutService from '../../services/commissionPayoutService';
import apiClient from '../../services/apiClient';
import InvoicePDF from './InvoicePDF';
import { ROLES } from '../../utils/constants';

// ─── Agent Summary Card (Improvement #8) ─────────────────────────────────────
const AgentSummary = ({ agentName, totalStudentsPaid, totalCommission, currency }) => (
    <div className="bg-gradient-to-r from-indigo-50 to-indigo-100/50 border border-indigo-200 rounded-2xl p-4 mb-4">
        <div className="flex flex-wrap gap-6 items-center">
            <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                <div className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center shrink-0">
                    <FiUser className="text-white" size={18} />
                </div>
                <div>
                    <p className="font-black text-slate-800 text-sm">{agentName}</p>
                    <p className="text-xs text-slate-500">Agent</p>
                </div>
            </div>
            <div className="flex gap-6">
                <div>
                    <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Total Students Paid</p>
                    <p className="font-black text-indigo-700 text-xl">{totalStudentsPaid}</p>
                </div>
                <div>
                    <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Total Commission</p>
                    <p className="font-black text-emerald-700 text-xl">
                        {totalCommission > 0
                            ? `${currency || 'USD'} ${Number(totalCommission).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            : 'N/A'}
                    </p>
                </div>
            </div>
        </div>
    </div>
);

// ─── Agent Group Card ─────────────────────────────────────────────────────────
const AgentGroup = ({ group, onPrint, onViewProof }) => {
    const [expanded, setExpanded] = useState(true);
    const agentName = group.agentSnapshot?.name || 'Unknown Agent';

    return (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mb-6">
            {/* Agent header + summary (Improvement #8) */}
            <button
                onClick={() => setExpanded(v => !v)}
                className="w-full flex items-center justify-between px-6 py-4 bg-slate-50 hover:bg-slate-100 transition-colors border-b border-slate-200"
            >
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                        <FiUser className="text-emerald-600" size={18} />
                    </div>
                    <div className="text-left">
                        <p className="font-black text-slate-800 text-sm">{agentName}</p>
                        <p className="text-xs text-slate-500">
                            {group.agentSnapshot?.email || ''} · {group.payouts?.length || 0} paid
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-4">
                    <div className="text-right hidden sm:block">
                        <p className="text-xs text-slate-400 font-semibold uppercase">Commission</p>
                        <p className="font-black text-emerald-700 text-sm">
                            {group.totalCommission > 0
                                ? `${group.currency || 'USD'} ${Number(group.totalCommission).toLocaleString('en-US', { minimumFractionDigits: 2 })}`
                                : 'N/A'}
                        </p>
                    </div>
                    <span className="text-xs font-bold bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full border border-emerald-100 hidden sm:block">
                        {group.totalStudentsPaid} students
                    </span>
                    {expanded ? <FiChevronUp className="text-slate-400" /> : <FiChevronDown className="text-slate-400" />}
                </div>
            </button>

            {expanded && (
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="bg-slate-50/50 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] border-b border-slate-100">
                            <tr>
                                <th className="px-4 py-3 text-center w-12">S.N.</th>
                                <th className="px-5 py-3">Student</th>
                                <th className="px-5 py-3">Nationality</th>
                                <th className="px-5 py-3">Passport No</th>
                                <th className="px-5 py-3">University / Program</th>
                                <th className="px-5 py-3 text-center">Commission</th>
                                <th className="px-5 py-3 text-center">Status</th>
                                <th className="px-5 py-3 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {(group.payouts || []).map((payout, idx) => {
                                const s = payout.studentSnapshot || {};
                                const p = payout.programSnapshot || {};

                                return (
                                    <tr key={payout._id} className="hover:bg-slate-50/40 transition-colors">
                                        <td className="px-4 py-3 text-center text-xs font-bold text-slate-400">
                                            {idx + 1}
                                        </td>
                                        <td className="px-5 py-3">
                                            <p className="text-xs font-bold text-indigo-600">{s.uniqueId || '—'}</p>
                                            <p className="font-semibold text-slate-800 text-sm">{s.name || '—'}</p>
                                            <p className="text-xs text-slate-400">{s.email || ''}</p>
                                            {s.phone && <p className="text-xs text-slate-400">{s.phone}</p>}
                                        </td>
                                        <td className="px-5 py-3 text-sm text-slate-600">{s.nationality || '—'}</td>
                                        <td className="px-5 py-3">
                                            <span className="text-xs bg-slate-100 text-slate-600 font-mono px-2 py-0.5 rounded">
                                                {s.passportNumber || '—'}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3 text-sm font-medium text-slate-700">
                                            <p className="line-clamp-1">{p.universityName || '—'}</p>
                                            <p className="text-xs text-slate-400 line-clamp-1 font-normal">{p.programName || '—'}</p>
                                        </td>
                                        <td className="px-5 py-3 text-center">
                                            <div className="inline-flex flex-col items-center">
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 mb-0.5">
                                                    {payout.commissionPercent ?? '—'}%
                                                </span>
                                                <span className="text-xs font-black text-slate-800">
                                                    {payout.currency || 'USD'} {Number(payout.commissionAmount).toFixed(2)}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-5 py-3 text-center">
                                            <div>
                                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700">
                                                    <FiCheckCircle size={11} /> Paid
                                                </span>
                                                <p className="text-[10px] text-slate-400 mt-0.5">
                                                    {payout.paidDate ? new Date(payout.paidDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}
                                                </p>
                                            </div>
                                        </td>
                                        <td className="px-5 py-3 text-center">
                                            <div className="flex flex-col gap-1.5 items-center justify-center">
                                                <button
                                                    onClick={() => onPrint(payout)}
                                                    className="w-full px-2 py-1 bg-white border border-slate-200 hover:border-indigo-400 hover:text-indigo-600 text-slate-600 rounded-lg text-[10px] font-bold shadow-sm transition-all flex items-center justify-center gap-1"
                                                >
                                                    <FiPrinter size={10} /> Report
                                                </button>
                                                {payout.invoiceProof && (
                                                    <button
                                                        onClick={() => onViewProof(payout)}
                                                        className="w-full px-2 py-1 bg-emerald-50 border border-emerald-100 text-emerald-700 hover:bg-emerald-100 rounded-lg text-[10px] font-bold transition-all flex items-center justify-center gap-1"
                                                    >
                                                        <FiFile size={10} /> Payment
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

// ─── Main Page ─────────────────────────────────────────────────────────────────
const PaidPayout = () => {
    const toast = useToast();
    const { user } = useSelector((state) => state.auth);
    const userRole = user?.role;
    const isAdmin = userRole === ROLES.SUPER_ADMIN || userRole === ROLES.ADMIN;

    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(false);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalItems, setTotalItems] = useState(0);

    // Invoice / PDF state
    const [selectedPayout, setSelectedPayout] = useState(null);
    const [loadingInvoice, setLoadingInvoice] = useState(false);

    // Search / Filter state
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchQuery);
            setPage(1); // Reset to first page on search
        }, 500);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    const fetchPaid = useCallback(async (p = 1, search = '') => {
        setLoading(true);
        try {
            const res = await commissionPayoutService.getPaidPayouts({
                page: p,
                limit: 20,
                search: search
            });
            const data = res?.data || [];
            const pagination = res?.pagination || {};
            setGroups(data);
            setTotalItems(pagination.totalItems || 0);
            setTotalPages(Math.ceil((pagination.totalItems || 0) / (pagination.limit || 20)));
        } catch (err) {
            toast.error('Failed to load paid payouts');
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchPaid(page, debouncedSearch);
    }, [page, debouncedSearch, fetchPaid]);

    const handleViewProof = async (payout) => {
        try {
            const toastId = toast.loading('Opening proof...');
            const response = await apiClient.get(`/commission-payouts/invoice-file/${payout._id}`, {
                responseType: 'blob'
            });

            const file = new Blob([response.data], { type: response.headers['content-type'] });
            const fileURL = URL.createObjectURL(file);
            window.open(fileURL, '_blank');
            toast.dismiss(toastId);
        } catch (err) {
            console.error('Failed to open proof:', err);
            toast.error('Failed to open proof file. Please check authentication.');
        }
    };

    const handlePrint = async (payout) => {
        if (loadingInvoice) return;
        setLoadingInvoice(true);
        try {
            const res = await commissionPayoutService.getInvoice(payout._id);
            const payoutData = res?.data?.payout || payout;
            setSelectedPayout(payoutData);
        } catch (err) {
            toast.error('Failed to load invoice data');
            console.error(err);
        } finally {
            setLoadingInvoice(false);
        }
    };

    // Totals across all agents (summary bar)
    const grandTotal = groups.reduce((sum, g) => sum + (g.totalCommission || 0), 0);
    const grandStudents = groups.reduce((sum, g) => sum + (g.totalStudentsPaid || 0), 0);

    return (
        <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
            <PageHeader breadcrumbs={[{ label: 'Dashboard', link: '/dashboard' }, { label: 'Payout' }, { label: 'Paid' }]} />

            {/* Page header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-black text-slate-800">Paid Payouts</h1>
                    <p className="text-slate-500 text-sm mt-1">Commission payouts that have been processed</p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    {/* Search Field */}
                    <div className="relative min-w-[280px]">
                        <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                        <input
                            type="text"
                            placeholder={isAdmin ? "Search agent or student..." : "Search student..."}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all outline-none"
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 hover:bg-slate-100 rounded-full text-slate-400 transition-colors"
                            >
                                <FiX size={14} />
                            </button>
                        )}
                    </div>

                    <button
                        onClick={() => fetchPaid(page, debouncedSearch)}
                        disabled={loading}
                        className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 transition-all shadow-sm flex items-center gap-2 text-sm font-semibold"
                    >
                        <FiRefreshCw className={loading ? 'animate-spin' : ''} />
                        {loading ? 'Refreshing...' : 'Refresh'}
                    </button>
                </div>
            </div>

            {/* Stats bar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex items-center gap-3">
                    <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center"><FiUser className="text-indigo-600" size={20} /></div>
                    <div>
                        <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Total Agents</p>
                        <p className="font-black text-slate-800 text-xl">{groups.length}</p>
                    </div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex items-center gap-3">
                    <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center"><FiCheckCircle className="text-emerald-600" size={20} /></div>
                    <div>
                        <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Total Paid</p>
                        <p className="font-black text-slate-800 text-xl">{grandStudents}</p>
                    </div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex items-center gap-3">
                    <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center"><FiTrendingUp className="text-amber-600" size={20} /></div>
                    <div>
                        <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Total Commission</p>
                        <p className="font-black text-emerald-700 text-xl">
                            {grandTotal > 0
                                ? `USD ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                : 'N/A'}
                        </p>
                    </div>
                </div>
            </div>

            {/* Content */}
            {loading ? (
                <div className="flex flex-col items-center justify-center py-20 gap-4">
                    <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
                    <p className="text-slate-500 font-medium text-sm">Loading paid payouts...</p>
                </div>
            ) : groups.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 gap-3 bg-white rounded-2xl border border-slate-200 shadow-sm">
                    <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center">
                        <FiDollarSign className="text-slate-400" size={28} />
                    </div>
                    <p className="font-black text-slate-700 text-lg">No paid payouts yet</p>
                    <p className="text-slate-400 text-sm">Processed payouts will appear here.</p>
                </div>
            ) : (
                <>
                    {groups.map((group) => (
                        <AgentGroup
                            key={group._id}
                            group={group}
                            onPrint={handlePrint}
                            onViewProof={handleViewProof}
                        />
                    ))}

                    {/* Pagination */}
                    {totalPages > 1 && (
                        <div className="flex items-center justify-center gap-3 mt-6">
                            <button
                                onClick={() => setPage(p => Math.max(1, p - 1))}
                                disabled={page === 1}
                                className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-all shadow-sm"
                            >
                                ← Previous
                            </button>
                            <span className="text-sm font-bold text-slate-600">Page {page} of {totalPages}</span>
                            <button
                                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                disabled={page === totalPages}
                                className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-all shadow-sm"
                            >
                                Next →
                            </button>
                        </div>
                    )}
                </>
            )}

            {/* PDF Invoice renderer — mounts when a payout is selected */}
            {selectedPayout && (
                <InvoicePDF
                    payout={selectedPayout}
                    onClose={() => setSelectedPayout(null)}
                />
            )}
        </div>
    );
};

export default PaidPayout;
