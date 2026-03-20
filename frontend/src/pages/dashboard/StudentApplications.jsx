import React, { useState, useEffect } from 'react';
import { FileText, Building2, MapPin, Clock, DollarSign, ArrowRight, X, Globe, GraduationCap, Banknote, Calendar, Check, Loader2, Activity, CreditCard, ExternalLink, Bookmark } from 'lucide-react';
import applicationService from '../../services/applicationService';
import stageService from '../../services/stageService';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/layout/PageHeader';

const StudentApplications = () => {
    const [applications, setApplications] = useState([]);
    const [dynamicStages, setDynamicStages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchData = async () => {
            try {
                setLoading(true);
                const [appRes, stageRes] = await Promise.all([
                    applicationService.getApplications(),
                    stageService.getStagesWithSubStages().catch(() => ({ data: [] }))
                ]);

                // Sort applications: Paid first, then newest first
                const sortedApps = (appRes.data || []).sort((a, b) => {
                    const aPaid = (a.paymentStatus || '').toLowerCase() === 'paid';
                    const bPaid = (b.paymentStatus || '').toLowerCase() === 'paid';
                    if (aPaid && !bPaid) return -1;
                    if (!aPaid && bPaid) return 1;
                    return new Date(b.createdAt) - new Date(a.createdAt);
                });
                setApplications(sortedApps);
                setDynamicStages(stageRes.data || []);
            } catch (err) {
                console.error('Error fetching data:', err);
                setError('Failed to load your applications. Please try again later.');
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const getPaymentColor = (status) => {
        const colors = {
            paid: 'bg-green-50 text-green-700 border-green-200',
            unpaid: 'bg-amber-50 text-amber-700 border-amber-200',
            cancelled: 'bg-red-50 text-red-700 border-red-200',
            Cancelled: 'bg-red-50 text-red-700 border-red-200',
        };
        return colors[status] || 'bg-gray-50 text-gray-600 border-gray-200';
    };

    const renderApplicationCard = (application, index) => {
        const { programSnapshot: program, stage, applicationNo, createdAt, applicationStatus, paymentStatus, paymentDate } = application;
        const isCancelled = stage === 'Cancelled' || applicationStatus?.toLowerCase() === 'cancelled' || paymentStatus?.toLowerCase() === 'cancelled';

        const currentStageIdx = dynamicStages.findIndex(s =>
            (application.stageRef?._id === s._id) ||
            (application.stageRef === s._id) ||
            (s.name.toLowerCase() === (application.stageRef?.name || (stage ? stage.split(' → ')[0] : null))?.toLowerCase())
        );
        const currentStage = dynamicStages[currentStageIdx];
        const subStageRefId = application.subStageRef?._id?.toString() || application.subStageRef?.toString();

        // Calculate app counter: Newest at top = 1
        const appNumber = index + 1;

        return (
            <div key={application._id} className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden relative">
                {/* Header Section */}
                <div className="bg-gray-50/80 border-b border-gray-100 px-4 sm:px-6 py-3 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0">
                        <div className="w-fit text-xs sm:text-sm font-bold text-gray-500 bg-white border px-2.5 sm:px-3 py-1 rounded">
                            Application {appNumber}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs font-semibold text-gray-500 min-w-0">
                            <span>{applicationNo}</span>
                            <span className="text-gray-300">•</span>
                            <span>Applied: {new Date(createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</span>
                        </div>
                    </div>
                    <div>
                        <span className={`text-[10px] sm:text-xs font-black px-3 py-1 rounded-full border uppercase tracking-wider ${isCancelled ? 'bg-red-50 text-red-600 border-red-200' :
                            stage === 'Arrival' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            }`}>
                            {isCancelled ? 'Cancelled' : stage}
                        </span>
                    </div>
                </div>

                {/* Main Body */}
                <div className="p-4 sm:p-6">
                    {/* Top Row: University & Program Overview */}
                    <div className="flex flex-col md:flex-row gap-4 sm:gap-6 mb-6 sm:mb-8">
                        <div className="flex-1 flex gap-4 items-start">
                            <div className="h-10 w-10 sm:h-12 sm:w-12 bg-indigo-50 rounded-lg flex items-center justify-center text-indigo-600 border border-indigo-100 shrink-0">
                                <Building2 size={20} className="sm:w-6 sm:h-6" />
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-base sm:text-xl font-bold text-gray-900 leading-tight mb-1">
                                    {program?.programName || program?.program_name || program?.course_name || 'Unknown Program'}
                                </h2>
                                <h3 className="text-xs sm:text-sm font-medium text-gray-600 mb-1 break-words">
                                    {program?.universityName}
                                </h3>
                                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-gray-500">
                                    <Globe size={12} className="text-indigo-500" />
                                    {program?.countryName}
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:gap-6 md:justify-end shrink-0 w-full md:w-auto">
                            <div className="flex flex-col items-start gap-1 min-w-0">
                                <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Level</span>
                                <span className="text-xs sm:text-sm font-semibold text-gray-800 flex items-center gap-1"><GraduationCap size={14} className="text-gray-400 shrink-0" /> <span className="truncate">{program?.level || 'N/A'}</span></span>
                            </div>
                            <div className="flex flex-col items-start gap-1 min-w-0">
                                <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Duration</span>
                                <span className="text-xs sm:text-sm font-semibold text-gray-800 flex items-center gap-1"><Clock size={14} className="text-gray-400 shrink-0" /> <span className="truncate">{program?.duration || 'N/A'}</span></span>
                            </div>
                            <div className="flex flex-col items-start gap-1 min-w-0">
                                <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Fee</span>
                                <span className="text-xs sm:text-sm font-semibold text-gray-800 flex items-center gap-1"><Banknote size={14} className="text-gray-400 shrink-0" /> <span className="truncate">{program?.tuitionFee || program?.fae || program?.fee || 'N/A'}</span></span>
                            </div>
                            <div className="flex flex-col items-start gap-1 min-w-0">
                                <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Intakes</span>
                                <span className="text-xs sm:text-sm font-semibold text-gray-800 flex items-center gap-1"><Calendar size={14} className="text-gray-400 shrink-0" /> <span className="truncate">{program?.intake || 'N/A'}</span></span>
                            </div>
                        </div>
                    </div>

                    {/* Application Progress Bar */}
                    <div className="bg-gray-50/50 rounded-lg p-3 sm:p-5 border border-gray-100">
                        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 sm:mb-6 gap-3 sm:gap-4">
                            <h4 className="text-xs font-black text-gray-500 uppercase tracking-widest flex items-center gap-2">
                                <Activity size={14} className="text-gray-400" /> Application Progress
                            </h4>

                            <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-[11px] sm:text-xs font-semibold">
                                <span className="flex items-center gap-1 text-gray-500"><CreditCard size={14} /> Payment:</span>
                                <span className={`px-2 py-0.5 rounded border uppercase ${getPaymentColor(paymentStatus)}`}>
                                    {paymentStatus || 'Unpaid'}
                                </span>
                                <span className="text-gray-500">
                                    {paymentStatus?.toLowerCase() === 'cancelled' ? null : paymentDate ? `on ${new Date(paymentDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}` : null}
                                </span>
                            </div>
                        </div>

                        <div className="w-full overflow-x-auto pb-4 custom-scrollbar relative">
                            {dynamicStages.length > 0 ? (
                                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', position: 'relative', minWidth: '600px' }}>
                                    <div style={{ position: 'absolute', top: '14px', left: '20px', right: '20px', height: '3px', background: '#e5e7eb', zIndex: 0 }} />

                                    {currentStageIdx >= 0 && (
                                        <div style={{
                                            position: 'absolute', top: '14px', left: '20px',
                                            width: isCancelled ? 'calc(100% - 40px)' : (currentStageIdx === 0 ? '0%' : `${(currentStageIdx / (dynamicStages.length - 1)) * 100}%`),
                                            maxWidth: 'calc(100% - 40px)', height: '3px',
                                            background: isCancelled ? '#ef4444' : '#6366f1',
                                            zIndex: 1, transition: 'width 0.5s ease'
                                        }} />
                                    )}

                                    {dynamicStages.map((s, i) => {
                                        const isCompleted = i < currentStageIdx;
                                        const isCurrent = i === currentStageIdx;

                                        return (
                                            <div key={s._id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative', zIndex: 2, flex: '1 1 0', minWidth: 0 }}>
                                                <div style={{
                                                    width: '30px', height: '30px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 800, transition: 'all 0.3s ease',
                                                    ...(isCancelled ? { background: '#ef4444', color: 'white', border: 'none' }
                                                        : isCompleted ? { background: '#6366f1', color: 'white' }
                                                            : isCurrent ? { background: 'white', color: '#6366f1', border: '2px solid #6366f1', boxShadow: '0 0 0 3px rgba(99,102,241,0.1)' }
                                                                : { background: 'white', color: '#9ca3af', border: '2px solid #d1d5db' })
                                                }}>
                                                    {isCancelled ? <X size={14} strokeWidth={3} /> : (isCompleted ? <Check size={14} strokeWidth={3} /> : i + 1)}
                                                </div>
                                                <span style={{
                                                    marginTop: '10px', fontSize: '10px', fontWeight: isCurrent ? 800 : 600,
                                                    color: isCancelled ? '#ef4444' : isCompleted ? '#6366f1' : isCurrent ? '#4f46e5' : '#9ca3af',
                                                    textAlign: 'center', lineHeight: '1.2', maxWidth: '70px', wordBreak: 'break-word', whiteSpace: 'pre-line'
                                                }}>
                                                    {s.name.replace('-', '\n')}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="text-center py-2 text-gray-500 text-sm font-bold">
                                    Current Stage: {stage}
                                </div>
                            )}
                        </div>

                        {!isCancelled && currentStage && currentStage.subStages?.length > 0 && (
                            <div className="mt-4 pt-4 border-t border-gray-100 flex flex-col md:flex-row md:items-center gap-3 sm:gap-4">
                                <div className="flex items-center gap-2 text-[11px] font-bold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                                    Sub-stages for {currentStage.name}
                                </div>

                                <div className="flex flex-wrap gap-2">
                                    {currentStage.subStages.map((sub, si) => {
                                        const activeSubIdx = currentStage.subStages.findIndex(s => s._id?.toString() === subStageRefId);
                                        const subStatus = activeSubIdx === -1 ? 'pending' : activeSubIdx > si ? 'completed' : activeSubIdx === si ? 'active' : 'pending';

                                        return (
                                            <div key={sub._id} className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md border text-[10px] font-bold transition-all ${subStatus === 'active' ? 'bg-indigo-50 border-indigo-200 text-indigo-700 shadow-sm' :
                                                subStatus === 'completed' ? 'bg-indigo-50 border-indigo-100 text-indigo-500' :
                                                    'bg-white border-gray-200 text-gray-400'
                                                }`}>
                                                {subStatus === 'completed' ? <Check size={10} className="text-indigo-500" strokeWidth={3} /> : <span className="w-1 h-1 rounded-full bg-current opacity-50"></span>}
                                                {sub.name}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="w-10 h-10 text-indigo-600 animate-spin" />
                    <p className="text-gray-500 font-medium">Loading your applications...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 pb-8 sm:pb-12">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'My Applications' }
                ]}
            />

            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-gray-800">My Applications</h1>
                    <p className="text-gray-500 text-xs sm:text-sm mt-1">Track the status and progress of your university applications.</p>
                </div>
                <div className="w-full md:w-auto bg-white px-4 py-2 border border-gray-200 rounded-lg shadow-sm flex items-center justify-between md:justify-start gap-2">
                    <span className="text-xs sm:text-sm text-gray-500 font-medium">Total Applications:</span>
                    <span className="text-base sm:text-lg font-bold text-indigo-600">{applications.length}</span>
                </div>
            </div>

            {error && (
                <div className="bg-red-50 text-red-700 px-5 py-3 rounded-lg border border-red-200 flex items-center gap-2">
                    <X size={16} />
                    {error}
                </div>
            )}

            {applications.length === 0 && !error ? (
                <div className="text-center py-16 bg-white rounded-xl border border-gray-200 shadow-sm">
                    <div className="w-16 h-16 bg-indigo-50 rounded-full flex items-center justify-center mx-auto mb-4">
                        <FileText className="w-8 h-8 text-indigo-400" />
                    </div>
                    <h3 className="text-xl font-semibold text-gray-800">No Applications Yet</h3>
                    <p className="text-gray-500 mt-2 mb-6">You haven't applied to any programs yet.</p>
                    <Link to="/search-and-apply" className="inline-flex items-center px-6 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors font-medium">
                        Explore Programs
                        <ArrowRight className="w-4 h-4 ml-2" />
                    </Link>
                </div>
            ) : (
                <div className="space-y-8 sm:space-y-12">
                    {/* Active Applications Section */}
                    {applications.some(a => (a.paymentStatus || '').toLowerCase() === 'paid') && (
                        <div className="space-y-4 sm:space-y-6">
                            <div className="flex items-center gap-3 mb-2">
                                <div className="h-6 w-1 bg-indigo-600 rounded-full"></div>
                                <h2 className="text-xs sm:text-sm font-black text-slate-800 uppercase tracking-widest">Active Application</h2>
                            </div>
                            {applications
                                .filter(a => (a.paymentStatus || '').toLowerCase() === 'paid')
                                .map((application) => {
                                    const overallIndex = applications.findIndex(app => app._id === application._id);
                                    return renderApplicationCard(application, overallIndex);
                                })}
                        </div>
                    )}

                    {/* Application History Section */}
                    {applications.some(a => (a.paymentStatus || '').toLowerCase() !== 'paid') && (
                        <div className="space-y-4 sm:space-y-6">
                            <div className="flex items-center gap-3 mb-2">
                                <div className="h-6 w-1 bg-slate-400 rounded-full"></div>
                                <h2 className="text-xs sm:text-sm font-black text-slate-500 uppercase tracking-widest">Application History</h2>
                            </div>
                            {applications
                                .filter(a => (a.paymentStatus || '').toLowerCase() !== 'paid')
                                .map((application) => {
                                    const overallIndex = applications.findIndex(app => app._id === application._id);
                                    return renderApplicationCard(application, overallIndex);
                                })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default StudentApplications;
