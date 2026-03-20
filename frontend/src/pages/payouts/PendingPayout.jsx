import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSelector } from 'react-redux';
import {
    FiRefreshCw, FiDollarSign, FiUser, FiChevronDown, FiChevronUp,
    FiAlertCircle, FiSearch, FiCheckCircle, FiFileText, FiUsers, FiUpload
} from 'react-icons/fi';
import { useToast } from '../../components/ui/toast';
import PageHeader from '../../components/layout/PageHeader';
import commissionPayoutService from '../../services/commissionPayoutService';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '../../components/ui/alert-dialog';
import { ROLES } from '../../utils/constants';

// ─── Confirmation Dialog ────────────────────────────────────────────────────
const PayConfirmDialog = ({ open, onOpenChange, onConfirm, student, loading }) => {
    const fileInputRef = useRef(null);
    const [selectedFile, setSelectedFile] = useState(null);

    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            if (file.size > 5 * 1024 * 1024) {
                toast.error('File size must be less than 5MB');
                e.target.value = null;
                return;
            }
            if (file.type !== 'application/pdf') {
                toast.error('Only PDF files are allowed');
                e.target.value = null;
                return;
            }
            setSelectedFile(file);
        }
    };

    const handleConfirm = () => {
        onConfirm(selectedFile);
        setSelectedFile(null);
    };

    return (
        <AlertDialog open={open} onOpenChange={(val) => {
            if (!val) setSelectedFile(null);
            onOpenChange(val);
        }}>
            <AlertDialogContent className="rounded-2xl border-none shadow-2xl max-w-md">
                <AlertDialogHeader>
                    <AlertDialogTitle className="text-xl font-black text-slate-900 flex items-center gap-2">
                        <FiDollarSign className="text-emerald-600" /> Process Commission Payout
                    </AlertDialogTitle>
                    <AlertDialogDescription className="text-slate-600 pt-2 space-y-2" asChild>
                        <div className="space-y-4">
                            <p>Are you sure you want to process this payout?</p>
                            {student && (
                                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-sm">
                                    <p className="font-bold text-slate-700">{student.name}</p>
                                    <p className="text-slate-500">{student.university} · {student.program}</p>
                                    <p className="text-emerald-600 font-semibold mt-1">Commission: {student.commission}</p>
                                </div>
                            )}

                            {/* Optional File Upload */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5 leading-none">
                                    <FiUpload size={12} /> Upload Invoice Proof (Optional)
                                </label>
                                <div
                                    onClick={() => fileInputRef.current?.click()}
                                    className={`
                                        border-2 border-dashed rounded-xl p-4 transition-all cursor-pointer flex flex-col items-center justify-center gap-2
                                        ${selectedFile ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'}
                                    `}
                                >
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        onChange={handleFileChange}
                                        className="hidden"
                                        accept=".pdf"
                                    />
                                    {selectedFile ? (
                                        <div className="flex items-center gap-2 text-emerald-700">
                                            <FiFileText size={20} />
                                            <div className="text-left overflow-hidden">
                                                <p className="text-sm font-bold truncate max-w-[200px]">{selectedFile.name}</p>
                                                <p className="text-[10px] opacity-70">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                                            </div>
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setSelectedFile(null);
                                                    if (fileInputRef.current) fileInputRef.current.value = '';
                                                }}
                                                className="ml-auto text-emerald-400 hover:text-emerald-600 p-1"
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    ) : (
                                        <>
                                            <FiUpload className="text-slate-300" size={24} />
                                            <p className="text-[10px] text-slate-400 font-medium">Click to upload PDF invoice (Max 5MB)</p>
                                        </>
                                    )}
                                </div>
                            </div>

                            <p className="text-xs text-slate-500 font-medium">
                                ⚠️ This action will mark the payout as completed. It cannot be undone.
                            </p>
                        </div>
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="mt-4 gap-2">
                    <AlertDialogCancel className="rounded-xl border-2 px-6">Cancel</AlertDialogCancel>
                    <AlertDialogAction
                        onClick={handleConfirm}
                        disabled={loading}
                        className="bg-emerald-600 hover:bg-emerald-700 rounded-xl px-6 font-bold shadow-lg shadow-emerald-600/20 flex items-center gap-2"
                    >
                        {loading ? (
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                            <><FiCheckCircle size={16} /> Confirm & Pay</>
                        )}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
};


// ─── Agent Group Card ────────────────────────────────────────────────────────
const AgentGroup = ({ group, onPay, processingId, userRole }) => {
    const isAdmin = userRole === ROLES.SUPER_ADMIN || userRole === ROLES.ADMIN;
    const [expanded, setExpanded] = useState(true);
    const agent = group.agent || {};
    const agentName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'Unknown Agent';
    const apps = group.applications || [];

    return (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mb-4">
            {/* Agent header */}
            <button
                onClick={() => setExpanded(v => !v)}
                className="w-full flex items-center justify-between px-6 py-4 bg-slate-50 hover:bg-slate-100 transition-colors border-b border-slate-200"
            >
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-indigo-100 flex items-center justify-center shrink-0">
                        <FiUser className="text-indigo-600" size={16} />
                    </div>
                    <div className="text-left">
                        <p className="font-bold text-slate-800 text-sm">{agentName}</p>
                        <p className="text-xs text-slate-500">{agent.email || ''}</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${apps.length > 0
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-slate-100 text-slate-400'
                        }`}>
                        {apps.length} pending
                    </span>
                    {expanded ? <FiChevronUp className="text-slate-400" size={16} /> : <FiChevronDown className="text-slate-400" size={16} />}
                </div>
            </button>

            {/* Table */}
            {expanded && (
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="bg-slate-50/50 text-[10px] font-bold text-slate-400 uppercase tracking-[0.12em] border-b border-slate-100">
                            <tr>
                                <th className="px-4 py-3 text-center w-12">S.N.</th>
                                <th className="px-5 py-3">Student</th>
                                <th className="px-5 py-3">Nationality</th>
                                <th className="px-5 py-3">Passport No</th>
                                <th className="px-5 py-3">University / Program</th>
                                <th className="px-5 py-3 text-center">Commission</th>
                                <th className="px-5 py-3 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {apps.map((app, idx) => {
                                const student = app.student || {};
                                const snap = app.programSnapshot || {};
                                const studentName = `${student.firstName || ''} ${student.lastName || ''}`.trim();
                                const isProcessing = processingId === String(app._id);

                                return (
                                    <tr key={app._id} className="hover:bg-slate-50/40 transition-colors">
                                        <td className="px-4 py-3 text-center text-xs font-bold text-slate-400">
                                            {idx + 1}
                                        </td>
                                        <td className="px-5 py-3">
                                            <p className="text-xs font-bold text-indigo-600">{student.uniqueId || '—'}</p>
                                            <p className="font-semibold text-slate-800 text-sm">{studentName || '—'}</p>
                                            <p className="text-xs text-slate-400">{student.email || ''}</p>
                                            <p className="text-[10px] text-slate-400 font-medium">{student.phone || ''}</p>
                                        </td>
                                        <td className="px-5 py-3 text-sm text-slate-600">{student.nationality || '—'}</td>
                                        <td className="px-5 py-3">
                                            <span className="text-xs bg-slate-100 text-slate-600 font-mono px-2 py-0.5 rounded">
                                                {student.passportNumber || '—'}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3 text-sm font-medium text-slate-700 max-w-[220px]">
                                            <p className="line-clamp-1">{snap.universityName || '—'}</p>
                                            <p className="text-xs text-slate-400 font-normal line-clamp-1 mt-0.5">{snap.programName || '—'}</p>
                                        </td>
                                        <td className="px-5 py-3 text-center">
                                            <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700">
                                                {snap.commission || '—'}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3 text-center">
                                            {isAdmin ? (
                                                <button
                                                    onClick={() => onPay(app, agentName)}
                                                    disabled={isProcessing}
                                                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-sm shadow-emerald-600/20 transition-all active:scale-95 disabled:opacity-60 flex items-center gap-1.5 mx-auto"
                                                >
                                                    {isProcessing ? (
                                                        <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                                    ) : (
                                                        <><FiDollarSign size={13} /> Pay</>
                                                    )}
                                                </button>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-600 border border-amber-100 mx-auto">
                                                    <FiAlertCircle size={12} /> Pending
                                                </span>
                                            )}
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

// ─── Main Page ────────────────────────────────────────────────────────────────
const PendingPayout = () => {
    const toast = useToast();
    const { user } = useSelector((state) => state.auth);
    const userRole = user?.role;
    const isAdmin = userRole === ROLES.SUPER_ADMIN || userRole === ROLES.ADMIN;

    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(false);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalAgents, setTotalAgents] = useState(0);
    const [totalPendingApps, setTotalPendingApps] = useState(0);

    // Filters
    const [agentSearch, setAgentSearch] = useState('');
    const [universityFilter, setUniversityFilter] = useState('');
    const [appliedFilters, setAppliedFilters] = useState({ agent: '', university: '' });

    // Confirm dialog
    const [confirmState, setConfirmState] = useState({ open: false, app: null, agentName: '' });
    const [processingId, setProcessingId] = useState(null);

    const fetchPending = useCallback(async (p = 1, filters = appliedFilters) => {
        setLoading(true);
        try {
            const res = await commissionPayoutService.getPendingPayouts({
                page: p,
                limit: 20,
                agent: filters.agent || undefined,
                university: filters.university || undefined,
            });
            const data = res?.data || [];
            const pagination = res?.pagination || {};
            setGroups(data);
            setTotalAgents(pagination.totalItems || 0);
            setTotalPendingApps(pagination.totalPendingApps || 0);
            setTotalPages(Math.ceil((pagination.totalItems || 0) / (pagination.limit || 20)));
        } catch (err) {
            toast.error('Failed to load pending payouts');
        } finally {
            setLoading(false);
        }
    }, [appliedFilters]);

    useEffect(() => {
        fetchPending(page, appliedFilters);
    }, [page, appliedFilters]);

    const handleSearch = () => {
        const filters = { agent: agentSearch, university: universityFilter };
        setAppliedFilters(filters);
        setPage(1);
    };

    const handleClear = () => {
        setAgentSearch('');
        setUniversityFilter('');
        setAppliedFilters({ agent: '', university: '' });
        setPage(1);
    };

    const handlePayClick = (app, agentName) => {
        const student = app.student || {};
        const snap = app.programSnapshot || {};
        setConfirmState({
            open: true,
            app,
            agentName,
            studentInfo: {
                name: `${student.firstName || ''} ${student.lastName || ''}`.trim(),
                university: snap.universityName || '—',
                program: snap.programName || '—',
                commission: snap.commission || '—',
            },
        });
    };

    const handleConfirmPay = async (file) => {
        const { app } = confirmState;
        if (!app) return;

        setProcessingId(String(app._id));
        setConfirmState(s => ({ ...s, open: false }));

        try {
            const formData = file ? new FormData() : null;
            if (file) {
                formData.append('invoice', file);
            }

            await commissionPayoutService.processPayment(String(app._id), formData);
            toast.success('✅ Commission payout processed successfully!');
            setGroups(prev =>
                prev.map(g => ({
                    ...g,
                    applications: g.applications.filter(a => String(a._id) !== String(app._id)),
                    pendingCount: Math.max(0, (g.pendingCount || 0) - 1),
                }))
            );
            setTotalPendingApps(prev => Math.max(0, prev - 1));
        } catch (err) {
            if (err?.response?.status === 409) {
                toast.error('⚠️ This application has already been paid out.');
            } else {
                toast.error(err?.response?.data?.message || 'Failed to process payout');
            }
        } finally {
            setProcessingId(null);
        }
    };

    return (
        <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
            <PageHeader breadcrumbs={[{ label: 'Dashboard', link: '/dashboard' }, { label: 'Payout' }, { label: 'Pending' }]} />

            {/* Page title + Refresh */}
            <div className="flex items-center justify-between mb-5">
                <h1 className="text-2xl font-black text-slate-800">Pending Payouts</h1>
                <button
                    onClick={() => fetchPending(page, appliedFilters)}
                    disabled={loading}
                    className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 transition-all shadow-sm flex items-center gap-2 text-sm font-semibold"
                >
                    <FiRefreshCw className={loading ? 'animate-spin' : ''} size={15} />
                    {loading ? 'Loading...' : 'Refresh'}
                </button>
            </div>

            {/* Stats bar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex items-center gap-3">
                    <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center shrink-0">
                        <FiUsers className="text-indigo-500" size={18} />
                    </div>
                    <div>
                        <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Agents with Pending</p>
                        <p className="font-black text-slate-800 text-xl">{totalAgents}</p>
                    </div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex items-center gap-3">
                    <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center shrink-0">
                        <FiFileText className="text-amber-500" size={18} />
                    </div>
                    <div>
                        <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Pending Applications</p>
                        <p className="font-black text-slate-800 text-xl">{totalPendingApps}</p>
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 mb-5">
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                        <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                        <input
                            type="text"
                            placeholder="Search by agent name or email..."
                            value={agentSearch}
                            onChange={e => setAgentSearch(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && handleSearch()}
                            className="w-full pl-9 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-300 transition-all"
                        />
                    </div>
                    <div className="relative flex-1">
                        <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                        <input
                            type="text"
                            placeholder="Filter by university..."
                            value={universityFilter}
                            onChange={e => setUniversityFilter(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && handleSearch()}
                            className="w-full pl-9 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-300 transition-all"
                        />
                    </div>
                    <button
                        onClick={handleSearch}
                        className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-bold shadow-sm shadow-indigo-600/20 transition-all"
                    >
                        Search
                    </button>
                    {(appliedFilters.agent || appliedFilters.university) && (
                        <button
                            onClick={handleClear}
                            className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-sm font-semibold transition-all"
                        >
                            Clear
                        </button>
                    )}
                </div>
            </div>

            {/* Content */}
            {loading ? (
                <div className="flex flex-col items-center justify-center py-20 gap-4">
                    <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
                    <p className="text-slate-500 font-medium text-sm">Loading...</p>
                </div>
            ) : groups.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 gap-3 bg-white rounded-2xl border border-slate-200 shadow-sm">
                    <div className="w-14 h-14 bg-slate-50 rounded-2xl flex items-center justify-center">
                        <FiAlertCircle className="text-slate-400" size={28} />
                    </div>
                    <p className="font-black text-slate-700 text-lg">No Agents Found</p>
                    <p className="text-slate-400 text-sm">No agents match your current filters.</p>
                </div>
            ) : (
                <>
                    {groups.map(group => (
                        <AgentGroup
                            key={String(group._id)}
                            group={group}
                            onPay={handlePayClick}
                            processingId={processingId}
                            userRole={userRole}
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
                            <span className="text-sm font-bold text-slate-600">
                                Page {page} of {totalPages}
                            </span>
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

            {/* Confirmation Dialog */}
            <PayConfirmDialog
                open={confirmState.open}
                onOpenChange={open => setConfirmState(s => ({ ...s, open }))}
                onConfirm={handleConfirmPay}
                student={confirmState.studentInfo}
                loading={!!processingId}
            />
        </div>
    );
};

export default PendingPayout;
