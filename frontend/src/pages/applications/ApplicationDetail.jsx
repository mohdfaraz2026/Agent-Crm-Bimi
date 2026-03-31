import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    User, GraduationCap, Building2, DollarSign,
    Clock, Mail, FileText, Activity,
    AlertCircle, CreditCard, Download, Tag
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import applicationService from '../../services/applicationService';
import { stageService } from '../../services/stageService';
import { studentService } from '../../services/studentService';
import { useToast } from '../../components/ui/toast';
import { useSelector } from 'react-redux';
import { ROLES } from '../../utils/constants';

/* ────────────────────────────────────────────── */
/*  Progress Bar Component (Dynamic from DB)      */
/* ────────────────────────────────────────────── */
const StageProgressBar = ({ currentStageRef, currentSubStageRef, currentStageName }) => {
    const [stages, setStages] = useState([]);
    const [viewIndex, setViewIndex] = useState(null);

    useEffect(() => {
        stageService.getStagesWithSubStages()
            .then(res => {
                const stagesData = res.data || (Array.isArray(res) ? res : []);
                setStages(stagesData);
            })
            .catch(() => setStages([]));
    }, []);

    if (stages.length === 0) return null;

    const currentStageId = currentStageRef?._id?.toString() || currentStageRef?.toString();
    const currentSubStageId = currentSubStageRef?._id?.toString() || currentSubStageRef?.toString();

    // extract stage/sub names from legacy "Stage -> Sub" string
    const extractedStageName = currentStageName && currentStageName.includes('→')
        ? currentStageName.split('→')[0].trim()
        : currentStageName;

    const extractedSubName = currentStageName && currentStageName.includes('→')
        ? currentStageName.split('→')[1].trim()
        : null;

    let currentIndex = stages.findIndex(s => s._id?.toString() === currentStageId);
    if (currentIndex === -1 && extractedStageName) {
        currentIndex = stages.findIndex(s => s.name?.toLowerCase() === extractedStageName.toLowerCase());
    }

    const currentStage = stages[currentIndex] || null;
    let activeSubStage = currentStage?.subStages?.find(s => s._id?.toString() === currentSubStageId);
    if (!activeSubStage && currentStage && extractedSubName) {
        activeSubStage = currentStage.subStages.find(s => s.name?.toLowerCase() === extractedSubName.toLowerCase());
    }

    // Which stage to show in bottom panel
    const panelIndex = viewIndex !== null ? viewIndex : currentIndex;
    const panelStage = stages[panelIndex] || currentStage;
    const isPanelCompleted = panelIndex < currentIndex;
    const isPanelActive = panelIndex === currentIndex;

    const handleDotClick = (i) => {
        // Toggle: click again to deselect
        if (viewIndex === i) setViewIndex(null);
        else if (i <= currentIndex) setViewIndex(i); // only past/current clickable
    };

    return (
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '14px', overflow: 'hidden', marginBottom: '1.5rem' }}>

            {/* ── TOP: Horizontal stepper ── */}
            <div style={{ padding: '1rem 1.25rem 0.75rem', borderBottom: panelStage ? '1px solid #f3f4f6' : 'none' }}>
                <p style={{ fontSize: '0.65rem', fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.75rem' }}>
                    Application Progress
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 0, overflowX: 'auto', paddingBottom: '2px' }}>
                    {stages.map((stage, i) => {
                        const isCompleted = currentIndex > i;
                        const isActive = currentIndex === i;
                        const isViewing = viewIndex === i;

                        return (
                            <React.Fragment key={stage._id}>
                                {/* Step */}
                                <div
                                    onClick={() => handleDotClick(i)}
                                    style={{
                                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px',
                                        minWidth: '64px', flexShrink: 0,
                                        cursor: i <= currentIndex ? 'pointer' : 'default',
                                    }}>
                                    <div style={{
                                        width: '28px', height: '28px', borderRadius: '50%',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        fontSize: '0.65rem', fontWeight: 700,
                                        background: isCompleted ? '#4f46e5' : isActive ? '#2563eb' : '#f3f4f6',
                                        color: isCompleted || isActive ? '#fff' : '#9ca3af',
                                        boxShadow: isViewing
                                            ? '0 0 0 3px #c7d2fe'
                                            : isActive ? '0 0 0 3px #dbeafe' : 'none',
                                        border: isViewing
                                            ? '2px solid #4f46e5'
                                            : isActive ? '2px solid #2563eb' : '2px solid transparent',
                                        transition: 'all 0.2s'
                                    }}>
                                        {isCompleted ? '✓' : i + 1}
                                    </div>
                                    <span style={{
                                        fontSize: '0.62rem', fontWeight: isActive || isViewing ? 700 : 500,
                                        color: isCompleted ? '#4338ca' : isActive ? '#1d4ed8' : '#9ca3af',
                                        textAlign: 'center', maxWidth: '64px',
                                        lineHeight: '1.2', wordBreak: 'break-word'
                                    }}>
                                        {stage.name}
                                    </span>
                                </div>
                                {/* Connector line */}
                                {i < stages.length - 1 && (
                                    <div style={{
                                        flex: 1, height: '2px', minWidth: '16px',
                                        background: isCompleted ? '#4f46e5' : '#e5e7eb',
                                        marginBottom: '18px'
                                    }} />
                                )}
                            </React.Fragment>
                        );
                    })}
                </div>
            </div>

            {/* ── BOTTOM: Stage detail panel ── */}
            {panelStage && (
                <div style={{
                    padding: '0.85rem 1.25rem',
                    background: isPanelCompleted ? '#eef2ff' : '#f8faff',
                    transition: 'background 0.2s'
                }}>
                    {/* Header */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: panelStage.subStages?.length ? '0.6rem' : 0 }}>
                        <div style={{
                            width: '8px', height: '8px', borderRadius: '50%', flexShrink: 0,
                            background: isPanelCompleted ? '#4f46e5' : '#2563eb',
                            boxShadow: isPanelCompleted ? '0 0 0 3px #c7d2fe' : '0 0 0 3px #dbeafe',
                        }} />
                        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: isPanelCompleted ? '#3730a3' : '#1e3a8a' }}>
                            {isPanelCompleted ? 'Completed: ' : 'Currently at: '}
                            {panelStage.name}
                        </span>
                        {isPanelActive && activeSubStage && (
                            <>
                                <span style={{ fontSize: '0.6rem', color: '#6b7280' }}>→</span>
                                <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#2563eb' }}>{activeSubStage.name}</span>
                            </>
                        )}
                        {isPanelCompleted && viewIndex !== null && (
                            <button onClick={() => setViewIndex(null)} style={{
                                marginLeft: 'auto', fontSize: '0.6rem', color: '#9ca3af',
                                background: 'none', border: 'none', cursor: 'pointer', padding: '2px 6px',
                                borderRadius: '4px'
                            }}>✕ close</button>
                        )}
                    </div>

                    {/* Sub-stages */}
                    {panelStage.subStages?.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', paddingLeft: '1.1rem' }}>
                            {panelStage.subStages.map((sub, si) => {
                                // For completed stages → all sub-stages are done
                                const isAllDone = isPanelCompleted;
                                const isCurrentSub = isPanelActive && sub._id?.toString() === currentSubStageId;
                                const subIndex = isPanelActive
                                    ? panelStage.subStages.findIndex(s => s._id?.toString() === currentSubStageId)
                                    : panelStage.subStages.length;
                                const isDoneSub = isAllDone || subIndex > si;

                                return (
                                    <div key={sub._id} style={{
                                        display: 'flex', alignItems: 'center', gap: '5px',
                                        padding: '3px 10px 3px 6px', borderRadius: '20px',
                                        background: isCurrentSub ? '#dbeafe' : isDoneSub ? '#eef2ff' : '#f3f4f6',
                                        border: `1px solid ${isCurrentSub ? '#93c5fd' : isDoneSub ? '#c7d2fe' : '#e5e7eb'}`,
                                    }}>
                                        <div style={{
                                            width: '14px', height: '14px', borderRadius: '50%',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            background: isCurrentSub ? '#2563eb' : isDoneSub ? '#4f46e5' : '#d1d5db',
                                            fontSize: '0.5rem', color: '#fff', fontWeight: 900, flexShrink: 0
                                        }}>
                                            {isDoneSub ? '✓' : si + 1}
                                        </div>
                                        <span style={{
                                            fontSize: '0.7rem',
                                            fontWeight: isCurrentSub ? 700 : isDoneSub ? 500 : 400,
                                            color: isCurrentSub ? '#1d4ed8' : isDoneSub ? '#3730a3' : '#6b7280',
                                        }}>
                                            {sub.name}
                                        </span>
                                        {isCurrentSub && (
                                            <span style={{
                                                width: '6px', height: '6px', borderRadius: '50%',
                                                background: '#2563eb', flexShrink: 0
                                            }} />
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

/* ────────────────────────────────────────────── */
/*  Info Row Component                            */
/* ────────────────────────────────────────────── */
const InfoItem = ({ label, value }) => (
    <div className="flex flex-col gap-0.5">
        <span className="text-[11px] font-semibold uppercase tracking-[0.03em] text-gray-400">{label}</span>
        <span className="text-sm font-medium text-gray-900">{value || 'N/A'}</span>
    </div>
);

const BADGE_BASE_CLASS = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold';

const getPaymentStatusBadgeClass = (status) => {
    if (status === 'paid') return `${BADGE_BASE_CLASS} border-emerald-200 bg-emerald-50 text-emerald-800`;
    if (status === 'cancelled') return `${BADGE_BASE_CLASS} border-red-200 bg-red-50 text-red-800`;
    return `${BADGE_BASE_CLASS} border-amber-200 bg-amber-50 text-amber-800`;
};

const getTimelineDotClass = (actionType) => {
    if (actionType === 'stage') return 'border-2 border-indigo-400 bg-indigo-600';
    if (actionType === 'mail') return 'border-2 border-cyan-300 bg-cyan-500';
    return 'border-2 border-amber-300 bg-amber-500';
};

/* ════════════════════════════════════════════════ */
/*  Main Component: ApplicationDetail              */
/* ════════════════════════════════════════════════ */
const ApplicationDetail = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const toast = useToast();
    const { user } = useSelector((state) => state.auth);
    const isMultipleUniversityEnabled =
        String(import.meta.env.VITE_MULTIPLE_UNIVERSITY || "")
            .trim()
            .toLowerCase() === "true";

    const [application, setApplication] = useState(null);
    const [loading, setLoading] = useState(true);
    const [studentProfile, setStudentProfile] = useState(null);
    const [availableStages, setAvailableStages] = useState([]);
    const [isSavingUpdates, setIsSavingUpdates] = useState(false);
    const [statusForm, setStatusForm] = useState({ status: '' });
    const [stageForm, setStageForm] = useState({ stageId: '', subStageId: '' });
    const toastRef = useRef(toast);
    const isFetchingRef = useRef(false);

    const canManageApplication = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COUNSELLOR].includes(user?.role);

    useEffect(() => {
        toastRef.current = toast;
    }, [toast]);

    const fetchData = useCallback(async () => {
        if (isFetchingRef.current) return;

        try {
            isFetchingRef.current = true;
            setLoading(true);
            const response = await applicationService.getApplicationById(id);
            setApplication(response.data);

            const stageRefId = response?.data?.stageRef?._id || response?.data?.stageRef || '';
            const subStageRefId = response?.data?.subStageRef?._id || response?.data?.subStageRef || '';

            setStatusForm((prev) => ({
                ...prev,
                status: response?.data?.paymentStatus || 'unpaid'
            }));

            setStageForm((prev) => ({
                ...prev,
                stageId: stageRefId?.toString() || '',
                subStageId: subStageRefId?.toString() || ''
            }));

            // Fetch student profile for documents (admission letter, all uploaded docs)
            const studentId = response?.data?.studentId?._id || response?.data?.studentId;
            if (studentId) {
                try {
                    const studentRes = await studentService.getStudentById(studentId);
                    // API returns: { success, data: { student: {...} } }
                    const profileData = studentRes?.data?.student || studentRes?.data || studentRes;
                    console.log('[ApplicationDetail] studentProfile loaded:', profileData);
                    console.log('[ApplicationDetail] studentProfile.documents:', profileData?.documents);
                    setStudentProfile(profileData);
                } catch (studentErr) {
                    console.warn('Could not fetch student profile:', studentErr);
                }
            }
        } catch (err) {
            console.error('Error:', err);
            toastRef.current?.error(err.response?.data?.message || 'Failed to load application');
        } finally {
            setLoading(false);
            isFetchingRef.current = false;
        }
    }, [id]);

    const fetchStages = useCallback(async () => {
        if (!canManageApplication) return;
        try {
            const response = await stageService.getStagesWithSubStages();
            const stagesData = response?.data || (Array.isArray(response) ? response : []);
            setAvailableStages(stagesData);
        } catch (error) {
            console.error('Error fetching stages:', error);
            setAvailableStages([]);
        }
    }, [canManageApplication]);

    useEffect(() => { fetchData(); }, [fetchData]);
    useEffect(() => { fetchStages(); }, [fetchStages]);

    const selectedStage = availableStages.find((stage) => stage._id?.toString() === stageForm.stageId);
    const selectedStageSubStages = selectedStage?.subStages || [];

    const getStagePosition = (stageId, subStageId) => {
        if (!stageId) return -1;

        const stageIndex = availableStages.findIndex((item) => item._id?.toString() === stageId?.toString());
        if (stageIndex < 0) return -1;

        const stage = availableStages[stageIndex];
        const subStages = stage?.subStages || [];
        const subIndex = subStageId
            ? subStages.findIndex((sub) => sub._id?.toString() === subStageId?.toString())
            : -1;

        const subOffset = subIndex >= 0 ? subIndex + 1 : 0;
        return (stageIndex * 1000) + subOffset;
    };

    const handleSaveUpdates = async () => {
        if (!stageForm.stageId) {
            toast.warning('Please select stage');
            return;
        }

        const currentStageId = (application?.stageRef?._id || application?.stageRef || '').toString();
        const currentSubStageId = (application?.subStageRef?._id || application?.subStageRef || '').toString();

        const currentPosition = getStagePosition(currentStageId, currentSubStageId);
        const requestedPosition = getStagePosition(stageForm.stageId, stageForm.subStageId || '');

        if (currentPosition >= 0 && requestedPosition >= 0 && requestedPosition < currentPosition) {
            toast.warning('Backward stage movement is not allowed. You can only move forward.');
            return;
        }

        const hasStatusChange = statusForm.status && statusForm.status !== application?.paymentStatus;
        const hasStageChange = stageForm.stageId !== currentStageId || (stageForm.subStageId || '') !== currentSubStageId;

        if (!hasStatusChange && !hasStageChange) {
            toast.info('No changes to save');
            return;
        }

        try {
            setIsSavingUpdates(true);

            if (hasStatusChange) {
                await applicationService.updateStatus(id, statusForm.status);
            }

            if (hasStageChange) {
                await applicationService.updateStage(
                    id,
                    stageForm.stageId,
                    stageForm.subStageId || undefined
                );
            }

            toast.success('Application updates saved successfully');
            await fetchData();
        } catch (error) {
            console.error('Application update error:', error);
            toast.error(error?.response?.data?.message || 'Failed to save updates');
        } finally {
            setIsSavingUpdates(false);
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center py-20">
                <div className="h-12 w-12 animate-spin rounded-full border-[3px] border-gray-200 border-t-indigo-600" />
            </div>
        );
    }

    if (!application) {
        return (
            <div className="rounded-2xl border border-gray-200 bg-white px-8 py-16 text-center">
                <AlertCircle size={48} className="mx-auto mb-4 text-gray-300" />
                <h3 className="mb-2 text-xl font-bold text-gray-900">Application Not Found</h3>
                <p className="text-gray-500">The application you're looking for doesn't exist or has been removed.</p>
                <button
                    onClick={() => navigate(-1)}
                    className="mt-4 rounded-md bg-indigo-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
                >
                    Go Back
                </button>
            </div>
        );
    }

    const student = application.studentId || {};
    const snapshot = application.programSnapshot || {};
    const statusHistory = application.statusHistory || [];
    const mailHistory = application.mailHistory || [];
    const movedDepartmentName =
        (application?.departmentRef && typeof application.departmentRef === 'object'
            ? application.departmentRef.name
            : '') || 'Not Assigned';
    const currentStageId = (application?.stageRef?._id || application?.stageRef || '').toString();
    const currentSubStageId = (application?.subStageRef?._id || application?.subStageRef || '').toString();
    const currentStageIndex = availableStages.findIndex((item) => item._id?.toString() === currentStageId);
    const currentStageObj = availableStages[currentStageIndex];
    const currentSubStageIndex = (currentStageObj?.subStages || []).findIndex((sub) => sub._id?.toString() === currentSubStageId);

    const formatDate = (d) => {
        if (!d) return '—';
        return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    };

    const formatDateTime = (d) => {
        if (!d) return '';
        return new Date(d).toLocaleString('en-IN', {
            day: '2-digit', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit', hour12: true
        });
    };

    const formatSize = (bytes) => {
        if (!bytes) return '';
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    };

    const backendUrl = import.meta.env.VITE_API_URL?.startsWith('http') 
        ? import.meta.env.VITE_API_URL.replace('/api', '') 
        : window.location.origin;

    const timeline = [...statusHistory]
        .filter((entry) => isMultipleUniversityEnabled || entry?.actionType !== 'mail')
        .sort((a, b) => new Date(b.changedAt) - new Date(a.changedAt));

    const payStatusColor = application.paymentStatus === 'paid'
        ? { bg: '#ecfdf5', border: '#6ee7b7', text: '#059669' }
        : application.paymentStatus === 'cancelled'
        ? { bg: '#fef2f2', border: '#fca5a5', text: '#dc2626' }
        : { bg: '#fffbeb', border: '#fcd34d', text: '#d97706' };

    // Reusable doc file row
    const DocRow = ({ doc, accentColor, index }) => (
        <div style={{
            display: 'flex', alignItems: 'center', gap: '0.5rem',
            padding: '0.5rem 0.75rem', background: `${accentColor}10`,
            border: `1px solid ${accentColor}40`, borderRadius: '8px', fontSize: '0.8rem'
        }}>
            <FileText size={15} style={{ color: accentColor, flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#1f2937' }}>
                    {doc.fileName || doc.originalName || `File ${index + 1}`}
                </div>
                <div style={{ fontSize: '0.68rem', color: '#6b7280' }}>
                    {formatSize(doc.size)}{doc.uploadedAt && ` • ${formatDateTime(doc.uploadedAt)}`}
                </div>
            </div>
            <a href={`${backendUrl}${doc.path.startsWith('/') ? '' : '/'}${doc.path}`} target="_blank" rel="noopener noreferrer"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '0.25rem 0.6rem', background: accentColor, color: 'white', borderRadius: '6px', fontSize: '0.72rem', fontWeight: 600, textDecoration: 'none', flexShrink: 0 }}>
                <Download size={11} /> View
            </a>
        </div>
    );

    const SectionCard = ({ header, icon, iconColor = '#6366f1', headerBg = '#f8fafc', badge, children }) => (
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '14px', overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.85rem 1.1rem', borderBottom: '1px solid #f3f4f6', background: headerBg }}>
                {React.cloneElement(icon, { size: 15, color: iconColor })}
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#374151' }}>{header}</span>
                {badge !== undefined && (
                    <span style={{ marginLeft: 'auto', background: '#e0e7ff', color: '#4338ca', borderRadius: '99px', padding: '2px 8px', fontSize: '0.7rem', fontWeight: 700 }}>{badge}</span>
                )}
            </div>
            <div style={{ padding: '1rem 1.1rem' }}>{children}</div>
        </div>
    );

    const EmptyState = ({ text }) => (
        <p style={{ color: '#9ca3af', fontSize: '0.82rem', padding: '0.65rem', background: '#f9fafb', borderRadius: '8px', border: '1px dashed #e5e7eb' }}>{text}</p>
    );

    return (
        <div className="w-full p-3 sm:p-6">
            <PageHeader breadcrumbs={[
                { label: 'Dashboard', link: '/dashboard' },
                { label: 'Applications', link: '/applications' },
                { label: 'Detail' }
            ]} />

            {/* ── Hero Header ── */}
            <div style={{
                background: 'linear-gradient(135deg, #1e3a8a 0%, #3730a3 60%, #4f46e5 100%)',
                borderRadius: '16px', padding: '1.25rem 1.5rem', marginBottom: '1.5rem', color: 'white'
            }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
                    <div>
                        <p style={{ color: 'white', fontSize: '0.65rem', fontWeight: 700, opacity: 0.65, letterSpacing: '0.1em', textTransform: 'uppercase', margin: '0 0 0.2rem' }}>Application</p>
                        <h1 style={{ color: 'white', fontSize: '1.4rem', fontWeight: 800, margin: '0 0 0.25rem' }}>{application.applicationNo}</h1>
                        <p style={{ color: 'white', margin: 0, fontSize: '0.85rem'}}>{snapshot.programName || 'Unknown Program'}</p>
                        <p style={{ color: 'white', margin: '0.1rem 0 0', fontSize: '0.75rem'}}>
                            {snapshot.universityName}{snapshot.countryName ? ` • ${snapshot.countryName}` : ''}
                        </p>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <span style={{ padding: '0.3rem 0.85rem', borderRadius: '99px', fontSize: '0.75rem', fontWeight: 700, background: payStatusColor.bg, color: payStatusColor.text, border: `1px solid ${payStatusColor.border}` }}>
                            {application.paymentStatus.charAt(0).toUpperCase() + application.paymentStatus.slice(1)}
                        </span>
                        {application.paymentStatus !== 'cancelled' && (
                            <span style={{ padding: '0.3rem 0.85rem', borderRadius: '99px', fontSize: '0.75rem', fontWeight: 700, background: 'rgba(255,255,255,0.15)', color: 'white', border: '1px solid rgba(255,255,255,0.3)' }}>
                                {application.stage}
                            </span>
                        )}
                        {isMultipleUniversityEnabled && application.isSent && (
                            <span style={{ padding: '0.3rem 0.85rem', borderRadius: '99px', fontSize: '0.75rem', fontWeight: 700, background: 'rgba(52,211,153,0.2)', color: '#6ee7b7', border: '1px solid rgba(52,211,153,0.4)' }}>
                                ✓ Sent
                            </span>
                        )}
                    </div>
                </div>
            </div>

            {/* ── Stage Progress ── */}
            <StageProgressBar
                currentStageRef={application.stageRef}
                currentSubStageRef={application.subStageRef}
                currentStageName={application.stage}
            />

            {/* ── Cards Grid ── */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 480px), 1fr))', gap: '1.25rem' }}>

                {/* ── Student & Program Info ── */}
                <SectionCard header="Student &amp; Program Details" icon={<User />}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                        
                        {/* Student Info */}
                        <div>
                            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.6rem' }}>Student Information</div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem 1rem' }}>
                                <InfoItem label="Name" value={`${student.firstName || ''} ${student.lastName || ''}`.trim()} />
                                <InfoItem label="Email" value={student.email} />
                                <InfoItem label="Phone" value={student.phone} />
                                <InfoItem label="Nationality" value={student.nationality} />
                                <InfoItem label="Passport No." value={student.passportNumber} />
                                <InfoItem label="Gender" value={student.gender} />
                            </div>
                        </div>

                        {/* Program Info */}
                        <div>
                            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0369a1', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.6rem' }}>Program Information</div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem 1rem', marginBottom: '0.85rem' }}>
                                <InfoItem label="Program" value={snapshot.programName} />
                                <InfoItem label="University" value={snapshot.universityName} />
                                <InfoItem label="Country" value={snapshot.countryName} />
                                <InfoItem label="Level" value={snapshot.level} />
                                <InfoItem label="Duration" value={snapshot.duration} />
                                <InfoItem label="Intake" value={snapshot.intake} />
                                {snapshot.specialization && <InfoItem label="Specialization" value={snapshot.specialization} />}
                                {snapshot.applicationDeadline && <InfoItem label="Deadline" value={snapshot.applicationDeadline} />}
                            </div>
                            {(snapshot.tuitionFee || snapshot.totalFee) && (
                                <div style={{ padding: '0.65rem 0.8rem', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', display: 'flex', flexWrap: 'wrap', gap: '1.25rem', marginBottom: '0.75rem' }}>
                                    {snapshot.tuitionFee && (
                                        <div>
                                            <div style={{ fontSize: '0.65rem', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Tuition Fee</div>
                                            <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#059669' }}>{snapshot.tuitionFee}</div>
                                        </div>
                                    )}
                                    {snapshot.totalFee && (
                                        <div>
                                            <div style={{ fontSize: '0.65rem', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Fee</div>
                                            <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#059669' }}>{snapshot.totalFee}</div>
                                        </div>
                                    )}
                                </div>
                            )}
                            {user?.role !== ROLES.STUDENT && snapshot.commission && (
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.55rem 0.8rem', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '10px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                        <Tag size={13} color="#2563eb" />
                                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#1e40af' }}>Agent Commission</span>
                                    </div>
                                    <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#1d4ed8' }}>{snapshot.commission}</span>
                                </div>
                            )}
                        </div>
                    </div>
                </SectionCard>

                {/* Application Status + Update Control */}
                <SectionCard header="Application Status" icon={<Activity />}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem 1rem', marginBottom: '1rem' }}>
                        <InfoItem label="Applied On" value={formatDate(application.applyDate)} />
                        <InfoItem label="Payment Date" value={formatDate(application.paymentDate)} />
                        <InfoItem label="Submitted by Agent" value={application.submittedByAgent ? 'Yes' : 'No'} />
                        <InfoItem label="Department" value={movedDepartmentName} />
                    </div>

                    {canManageApplication && (
                        <div style={{ border: '1px solid #e0e7ff', borderRadius: '12px', padding: '0.9rem', background: '#f5f3ff' }}>
                            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#3730a3', marginBottom: '0.5rem' }}>
                                Update Payment &amp; Stage
                            </div>
                            <p style={{ fontSize: '0.7rem', color: '#6b7280', marginBottom: '0.8rem', lineHeight: 1.5 }}>
                                You can jump forward stages but cannot move backward.
                            </p>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                                {[
                                    { label: 'Payment Status', content: (
                                        <select value={statusForm.status} onChange={(e) => setStatusForm((prev) => ({ ...prev, status: e.target.value }))}
                                            style={{ width: '100%', border: '1px solid #c7d2fe', borderRadius: '8px', padding: '0.5rem 0.75rem', fontSize: '0.85rem', outline: 'none', background: 'white', color: '#1f2937' }}>
                                            <option value="unpaid">Unpaid</option>
                                            <option value="paid">Paid</option>
                                            <option value="cancelled">Cancelled</option>
                                        </select>
                                    )},
                                    { label: 'Stage', content: (
                                        <select value={stageForm.stageId} onChange={(e) => setStageForm((prev) => ({ ...prev, stageId: e.target.value, subStageId: '' }))}
                                            style={{ width: '100%', border: '1px solid #c7d2fe', borderRadius: '8px', padding: '0.5rem 0.75rem', fontSize: '0.85rem', outline: 'none', background: 'white', color: '#1f2937' }}>
                                            <option value="">Select stage</option>
                                            {availableStages.map((s, si) => (
                                                <option key={s._id} value={s._id} disabled={currentStageIndex >= 0 && si < currentStageIndex}>{s.name}</option>
                                            ))}
                                        </select>
                                    )},
                                    { label: 'Sub Stage (Optional)', content: (
                                        <select value={stageForm.subStageId} onChange={(e) => setStageForm((prev) => ({ ...prev, subStageId: e.target.value }))}
                                            disabled={!stageForm.stageId || selectedStageSubStages.length === 0}
                                            style={{ width: '100%', border: '1px solid #c7d2fe', borderRadius: '8px', padding: '0.5rem 0.75rem', fontSize: '0.85rem', outline: 'none', background: !stageForm.stageId ? '#f3f4f6' : 'white', color: '#1f2937' }}>
                                            <option value="">Select sub stage</option>
                                            {selectedStageSubStages.map((sub, si) => (
                                                <option key={sub._id} value={sub._id}
                                                    disabled={stageForm.stageId === currentStageId && currentSubStageIndex >= 0 && si < currentSubStageIndex}>
                                                    {sub.name}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                ].map(({ label, content }) => (
                                    <div key={label}>
                                        <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.3rem' }}>{label}</label>
                                        {content}
                                    </div>
                                ))}
                                <button type="button" onClick={handleSaveUpdates}
                                    disabled={isSavingUpdates || !stageForm.stageId}
                                    style={{ width: '100%', padding: '0.6rem', background: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 700, cursor: !stageForm.stageId ? 'not-allowed' : 'pointer', opacity: !stageForm.stageId ? 0.6 : 1, transition: 'all 0.2s', marginTop: '0.25rem' }}>
                                    {isSavingUpdates ? 'Saving...' : 'Save Updates'}
                                </button>
                            </div>
                        </div>
                    )}
                </SectionCard>

                {/* ── ALL DOCUMENTS (Combined Card) ── */}
                <SectionCard header="Documents &amp; Payment" icon={<FileText />} iconColor="#3b82f6" headerBg="#eff6ff">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                        
                        {/* 1. Student Documents */}
                        <div>
                            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.45rem' }}>Student Documents</div>
                            {(() => {
                                const rawDocs = studentProfile?.documents || student?.documents;
                                let profileDocs = {};
                                if (rawDocs) {
                                    if (typeof rawDocs.entries === 'function') {
                                        profileDocs = Object.fromEntries(rawDocs);
                                    } else if (typeof rawDocs === 'object' && !Array.isArray(rawDocs)) {
                                        profileDocs = rawDocs;
                                    }
                                }

                                const getDocPath = (val) => {
                                    if (!val) return null;
                                    if (typeof val === 'string' && val.trim()) return val.trim();
                                    if (typeof val === 'object') {
                                        return val.path || val.documentUrl || val.url || val.filePath || null;
                                    }
                                    return null;
                                };

                                const docEntries = Object.entries(profileDocs).filter(([key, val]) => {
                                    if (key === 'admission_letter') return false;
                                    return !!getDocPath(val);
                                });

                                if (docEntries.length === 0) {
                                    return <EmptyState text={studentProfile ? 'No documents uploaded by student yet' : 'Loading student documents...'} />;
                                }

                                return (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                        {docEntries.map(([key, val]) => {
                                            const docPath = getDocPath(val);
                                            const docName = (typeof val === 'object' && (val.originalName || val.fileName))
                                                ? (val.originalName || val.fileName)
                                                : key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                                            const isPdf = docPath?.toLowerCase().endsWith('.pdf');
                                            return (
                                                <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.55rem 0.75rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
                                                    <FileText size={15} style={{ color: isPdf ? '#dc2626' : '#3b82f6', flexShrink: 0 }} />
                                                    <div style={{ flex: 1, minWidth: 0 }}>
                                                        <div style={{ fontWeight: 600, fontSize: '0.82rem', color: '#374151', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{docName}</div>
                                                        <div style={{ fontSize: '0.67rem', color: '#9ca3af', marginTop: '1px' }}>{key.replace(/_/g, ' ')}</div>
                                                    </div>
                                                    <a href={`${backendUrl}${docPath.startsWith('/') ? '' : '/'}${docPath}`} target="_blank" rel="noopener noreferrer"
                                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '0.2rem 0.55rem', background: '#eff6ff', color: '#1e40af', border: '1px solid #bfdbfe', borderRadius: '6px', fontSize: '0.72rem', fontWeight: 600, textDecoration: 'none', flexShrink: 0 }}>
                                                        <Download size={11} /> View
                                                    </a>
                                                </div>
                                            );
                                        })}
                                    </div>
                                );
                            })()}
                        </div>

                        {/* 2. Offer Letter */}
                        <div>
                            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0369a1', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.45rem' }}>Offer Letter</div>
                            {application.offerLetter?.length > 0 ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                    {application.offerLetter.map((doc, i) => <DocRow key={doc._id || i} doc={doc} accentColor="#0369a1" index={i} />)}
                                </div>
                            ) : <EmptyState text="No offer letter uploaded yet" />}
                        </div>

                        {/* 3. Visa Letter */}
                        <div>
                            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.45rem' }}>Visa Letter</div>
                            {application.visaLetter?.length > 0 ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                    {application.visaLetter.map((doc, i) => <DocRow key={doc._id || i} doc={doc} accentColor="#7c3aed" index={i} />)}
                                </div>
                            ) : <EmptyState text="No visa letter uploaded yet" />}
                        </div>

                        {/* 4. Admission Letter */}
                        <div>
                            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.45rem' }}>Admission Letter</div>
                            {(() => {
                                const rawDocs = studentProfile?.documents || student?.documents;
                                let profileDocs = {};
                                if (rawDocs) {
                                    if (typeof rawDocs.entries === 'function') {
                                        profileDocs = Object.fromEntries(rawDocs);
                                    } else if (typeof rawDocs === 'object' && !Array.isArray(rawDocs)) {
                                        profileDocs = rawDocs;
                                    }
                                }
                                const admissionVal = profileDocs['admission_letter'];
                                const admissionPath = typeof admissionVal === 'string' ? admissionVal : admissionVal?.path;

                                return admissionPath ? (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.55rem 0.75rem', background: '#ecfdf5', borderRadius: '8px', border: '1px solid #a7f3d0' }}>
                                        <FileText size={15} style={{ color: '#10b981', flexShrink: 0 }} />
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontWeight: 600, fontSize: '0.82rem', color: '#065f46' }}>Admission Letter</div>
                                            <div style={{ fontSize: '0.67rem', color: '#059669', fontWeight: 600, marginTop: '1px' }}>Issued Document</div>
                                        </div>
                                        <a href={`${backendUrl}${admissionPath.startsWith('/') ? '' : '/'}${admissionPath}`} target="_blank" rel="noopener noreferrer"
                                            style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '0.25rem 0.65rem', background: '#10b981', color: 'white', borderRadius: '6px', fontSize: '0.72rem', fontWeight: 600, textDecoration: 'none', flexShrink: 0 }}>
                                            <Download size={11} /> View
                                        </a>
                                    </div>
                                ) : (
                                    <EmptyState text={studentProfile ? 'No admission letter issued yet' : 'Loading...'} />
                                );
                            })()}
                        </div>

                        {/* 5. Payment & Invoice */}
                        <div>
                            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.45rem' }}>Payment &amp; Invoice Proof</div>
                            {application.paymentProof?.length > 0 ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                    {application.paymentProof.map((proof, i) => <DocRow key={proof._id || i} doc={proof} accentColor="#059669" index={i} />)}
                                </div>
                            ) : <EmptyState text="No payment proof uploaded yet" />}
                        </div>

                    </div>
                </SectionCard>


                {/* Mail History */}
                {isMultipleUniversityEnabled && user?.role !== ROLES.AGENT && user?.role !== ROLES.AGENT_STAFF && (
                    <SectionCard header="Mail History" icon={<Mail />} badge={mailHistory.length} style={{ gridColumn: '1 / -1' }}>
                        {mailHistory.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                                {[...mailHistory].sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt)).map((mail, i) => (
                                    <div key={mail._id || i} style={{ border: '1px solid #e5e7eb', borderRadius: '10px', padding: '0.85rem', background: '#f8fafc' }}>
                                        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                                            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1f2937' }}>To: {mail.sentTo}</span>
                                            <span style={{ fontSize: '0.7rem', color: '#9ca3af' }}>{formatDateTime(mail.sentAt)}</span>
                                        </div>
                                        {mail.subject && <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#374151', marginBottom: '0.15rem' }}>Subject: {mail.subject}</div>}
                                        {mail.sentByName && <div style={{ fontSize: '0.72rem', color: '#6b7280' }}>Sent by: {mail.sentByName}</div>}
                                        {mail.messageBody && <div style={{ fontSize: '0.78rem', color: '#6b7280', marginTop: '0.4rem', maxHeight: '60px', overflow: 'hidden' }}>{mail.messageBody}</div>}
                                        {mail.attachedDocuments?.length > 0 && (
                                            <div style={{ marginTop: '0.5rem', display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                                                {mail.attachedDocuments.map((doc, j) => (
                                                    <a key={j} href={`${backendUrl}/${doc.filePath}`} target="_blank" rel="noopener noreferrer"
                                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '0.25rem 0.5rem', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '6px', fontSize: '0.7rem', color: '#059669', textDecoration: 'none', fontWeight: 500 }}>
                                                        <FileText size={11} /> {doc.fileName || doc.documentKey}
                                                    </a>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        ) : <EmptyState text="No emails sent yet" />}
                    </SectionCard>
                )}

                {/* Activity Timeline */}
                <SectionCard header="Activity Timeline" icon={<Clock />} badge={timeline.length} style={{ gridColumn: '1 / -1' }}>
                    {timeline.length > 0 ? (
                        <div style={{ position: 'relative', paddingLeft: '1.5rem' }}>
                            <div style={{ position: 'absolute', left: '8px', top: 0, bottom: 0, width: '2px', background: '#e5e7eb' }} />
                            {timeline.map((entry, i) => (
                                <div key={entry._id || i} style={{ position: 'relative', paddingBottom: '1rem', paddingLeft: '0.85rem' }}>
                                    <div style={{
                                        position: 'absolute', left: '-21px', top: '10px',
                                        width: '12px', height: '12px', borderRadius: '50%',
                                        background: entry.actionType === 'stage' ? '#4f46e5' : entry.actionType === 'mail' ? '#06b6d4' : '#f59e0b',
                                        border: `2px solid ${entry.actionType === 'stage' ? '#c7d2fe' : entry.actionType === 'mail' ? '#a5f3fc' : '#fde68a'}`
                                    }} />
                                    <div style={{ fontSize: '0.68rem', color: '#9ca3af', marginBottom: '2px' }}>{formatDateTime(entry.changedAt)}</div>
                                    <div style={{ fontSize: '0.82rem', fontWeight: 500, color: '#374151' }}>
                                        {entry.actionType === 'status' && (<>Status: <strong>{entry.oldValue || entry.oldStatus}</strong> → <strong>{entry.newValue || entry.newStatus}</strong></>)}
                                        {entry.actionType === 'stage' && (<>Stage: <strong>{entry.oldValue}</strong> → <strong>{entry.newValue}</strong></>)}
                                        {entry.actionType === 'mail' && (<>{entry.newValue || entry.notes}</>)}
                                        {!entry.actionType && (<>{entry.notes || `${entry.oldStatus} → ${entry.newStatus}`}</>)}
                                    </div>
                                    {entry.changedByName && <div style={{ fontSize: '0.7rem', color: '#9ca3af', marginTop: '2px' }}>by {entry.changedByName}</div>}
                                </div>
                            ))}
                        </div>
                    ) : <EmptyState text="No activity recorded yet" />}
                </SectionCard>

            </div>
        </div>
    );
};

export default ApplicationDetail;

