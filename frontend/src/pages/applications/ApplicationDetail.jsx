import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    ArrowLeft, User, GraduationCap, Building2, DollarSign,
    Clock, Mail, FileText, Activity, MapPin, Calendar,
    CheckCircle2, AlertCircle, RefreshCw, CreditCard, Download, Tag
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import applicationService from '../../services/applicationService';
import { stageService } from '../../services/stageService';
import { useToast } from '../../components/ui/toast';
import { useSelector } from 'react-redux';
import { ROLES } from '../../utils/constants';
import './StudentApplicationsList.css';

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
    <div className="ad-info-item">
        <span className="ad-info-label">{label}</span>
        <span className="ad-info-value">{value || 'N/A'}</span>
    </div>
);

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
            <div className="sal-loading">
                <div className="sal-spinner" />
            </div>
        );
    }

    if (!application) {
        return (
            <div className="sal-empty">
                <AlertCircle size={48} className="sal-empty-icon" />
                <h3>Application Not Found</h3>
                <p>The application you're looking for doesn't exist or has been removed.</p>
                <button onClick={() => navigate(-1)} className="sal-btn-primary mt-4">Go Back</button>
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
        if (!d) return 'N/A';
        return new Date(d).toLocaleDateString('en-IN', {
            day: '2-digit', month: 'short', year: 'numeric'
        });
    };

    const formatDateTime = (d) => {
        if (!d) return '';
        return new Date(d).toLocaleString('en-IN', {
            day: '2-digit', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit', hour12: true
        });
    };

    // Sort combined timeline (newest first)
    const timeline = [...statusHistory]
        .filter((entry) => isMultipleUniversityEnabled || entry?.actionType !== 'mail')
        .sort((a, b) => new Date(b.changedAt) - new Date(a.changedAt));

    return (
        <div className="p-6 ad-container">
            <PageHeader breadcrumbs={[
                { label: 'Dashboard', link: '/dashboard' },
                { label: 'Applications', link: '/applications' },
                { label: 'Application Detail' }
            ]} />

            {/* Header */}
            <div className="ad-header">
                <div className="ad-header-left">
                    <div className="ad-header-info">
                        <h1>{application.applicationNo}</h1>
                        <div className="mt-2 flex flex-col gap-1.5 sm:gap-1 text-sm text-gray-600">
                            <span className="flex items-center gap-2">
                                <GraduationCap size={16} className="text-gray-400 shrink-0" />
                                {snapshot.programName || 'Unknown Program'}
                            </span>
                            <span className="flex items-center gap-2">
                                <Building2 size={16} className="text-gray-400 shrink-0" />
                                {snapshot.universityName || ''}
                            </span>
                        </div>
                    </div>
                </div>
                <div className="ad-badges">
                    <span className={`sal-badge ${application.paymentStatus === 'paid' ? 'sal-badge-emerald' :
                        application.paymentStatus === 'cancelled' ? 'sal-badge-red' : 'sal-badge-amber'
                        }`}>
                        <DollarSign size={12} />
                        {application.paymentStatus.charAt(0).toUpperCase() + application.paymentStatus.slice(1)}
                    </span>
                    {application.paymentStatus !== 'cancelled' && (
                        <>
                            <span className="sal-badge sal-badge-indigo">
                                <Clock size={12} />
                                {application.stage}
                            </span>
                            {isMultipleUniversityEnabled && application.isSent && (
                                <span className="sal-badge sal-badge-emerald">
                                    <Mail size={12} /> Sent
                                </span>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* Progress Bar */}
            <StageProgressBar
                currentStageRef={application.stageRef}
                currentSubStageRef={application.subStageRef}
                currentStageName={application.stage}
            />

            {/* Info Sections */}
            <div className="ad-grid">
                {/* Student Info */}
                <div className="ad-section">
                    <div className="ad-section-header"><User size={16} /> Student Information</div>
                    <div className="ad-section-body">
                        <div className="ad-info-grid">
                            <InfoItem label="Name" value={`${student.firstName || ''} ${student.lastName || ''}`.trim()} />
                            <InfoItem label="Email" value={student.email} />
                            <InfoItem label="Phone" value={student.phone} />
                            <InfoItem label="Nationality" value={student.nationality} />
                            <InfoItem label="Passport" value={student.passportNumber} />
                            <InfoItem label="Gender" value={student.gender} />
                        </div>
                    </div>
                </div>

                {/* Program Info */}
                <div className="ad-section">
                    <div className="ad-section-header"><GraduationCap size={16} /> Program Information</div>
                    <div className="ad-section-body">
                        <div className="ad-info-grid">
                            <InfoItem label="Program" value={snapshot.programName} />
                            <InfoItem label="University" value={snapshot.universityName} />
                            <InfoItem label="Country" value={snapshot.countryName} />
                            <InfoItem label="Level" value={snapshot.level} />
                            <InfoItem label="Duration" value={snapshot.duration} />
                            <InfoItem label="Specialization" value={snapshot.specialization} />
                            <InfoItem label="Intake" value={snapshot.intake} />
                            <InfoItem label="Tuition Fee" value={snapshot.tuitionFee} />
                            <InfoItem label="Total Fee" value={snapshot.totalFee} />
                            <InfoItem label="Total Tuition" value={snapshot.totalTuitionFee} />
                            <InfoItem label="Deadline" value={snapshot.applicationDeadline} />
                            {user?.role !== ROLES.STUDENT && (
                                <div className="col-span-1 sm:col-span-2 mt-2">
                                    <div style={{
                                        background: '#eff6ff',
                                        border: '1px solid #bfdbfe',
                                        borderRadius: '8px',
                                        padding: '10px 14px',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center'
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <Tag size={14} className="text-blue-600" />
                                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#1e40af', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Agent Commission</span>
                                        </div>
                                        <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#1d4ed8' }}>{snapshot.commission || 'N/A'}</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Application Status */}
                <div className="ad-section">
                    <div className="ad-section-header"><Activity size={16} /> Application Status</div>
                    <div className="ad-section-body">
                        <div className="ad-info-grid">
                            <InfoItem label="Application No" value={application.applicationNo} />
                            <InfoItem label="Stage" value={application.stage} />
                            <InfoItem label="Payment Status" value={application.paymentStatus} />
                            <InfoItem label="Applied On" value={formatDate(application.applyDate)} />
                            <InfoItem label="Payment Date" value={formatDate(application.paymentDate)} />
                            <InfoItem label="Submitted" value={application.submittedByAgent ? 'Yes' : 'No'} />
                        </div>

                        {canManageApplication && (
                            <div style={{ marginTop: '1rem', borderTop: '1px solid #e5e7eb', paddingTop: '1rem' }}>
                                <div style={{
                                    border: '1px solid #e5e7eb',
                                    background: '#f8fafc',
                                    borderRadius: '12px',
                                    padding: '14px'
                                }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#1f2937' }}>
                                            Update Payment & Stage
                                        </div>
                                        <span style={{ fontSize: '0.72rem', color: '#6b7280' }}>Changes save from one button</span>
                                    </div>
                                    <p style={{ fontSize: '0.74rem', color: '#6b7280', marginBottom: '0.6rem' }}>
                                        Note: You can jump forward to any stage/sub-stage, but cannot move backward.
                                    </p>

                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.65rem' }}>
                                        <div>
                                            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#6b7280', marginBottom: '0.35rem' }}>
                                            Payment Status
                                            </label>
                                            <select
                                                value={statusForm.status}
                                                onChange={(e) => setStatusForm((prev) => ({ ...prev, status: e.target.value }))}
                                                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                                            >
                                                <option value="unpaid">Unpaid</option>
                                                <option value="paid">Paid</option>
                                                <option value="cancelled">Cancelled</option>
                                            </select>
                                        </div>

                                        <div>
                                            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#6b7280', marginBottom: '0.35rem' }}>
                                            Stage
                                            </label>
                                            <select
                                                value={stageForm.stageId}
                                                onChange={(e) => {
                                                    const nextStageId = e.target.value;
                                                    setStageForm((prev) => ({ ...prev, stageId: nextStageId, subStageId: '' }));
                                                }}
                                                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                                            >
                                                <option value="">Select stage</option>
                                                {availableStages.map((stageOption, stageIndex) => (
                                                    <option
                                                        key={stageOption._id}
                                                        value={stageOption._id}
                                                        disabled={currentStageIndex >= 0 && stageIndex < currentStageIndex}
                                                    >
                                                        {stageOption.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#6b7280', marginBottom: '0.35rem' }}>
                                            Sub Stage (Optional)
                                            </label>
                                            <select
                                                value={stageForm.subStageId}
                                                onChange={(e) => setStageForm((prev) => ({ ...prev, subStageId: e.target.value }))}
                                                disabled={!stageForm.stageId || selectedStageSubStages.length === 0}
                                                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm disabled:bg-gray-100"
                                            >
                                                <option value="">Select sub stage</option>
                                                {selectedStageSubStages.map((subStageOption, subStageIndex) => (
                                                    <option
                                                        key={subStageOption._id}
                                                        value={subStageOption._id}
                                                        disabled={
                                                            stageForm.stageId === currentStageId &&
                                                            currentSubStageIndex >= 0 &&
                                                            subStageIndex < currentSubStageIndex
                                                        }
                                                    >
                                                        {subStageOption.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#6b7280', marginBottom: '0.35rem' }}>
                                                Department (Moved To)
                                            </label>
                                            <input
                                                type="text"
                                                value={movedDepartmentName}
                                                disabled
                                                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-gray-100 text-gray-700 cursor-not-allowed"
                                            />
                                        </div>
                                    </div>

                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.75rem' }}>
                                    <button
                                        type="button"
                                        onClick={handleSaveUpdates}
                                        disabled={isSavingUpdates || !stageForm.stageId}
                                        className="sal-btn-primary"
                                        style={{ minWidth: '170px', opacity: (isSavingUpdates || !stageForm.stageId) ? 0.7 : 1 }}
                                    >
                                        {isSavingUpdates ? 'Saving Changes...' : 'Save Updates'}
                                    </button>
                                </div>
                            </div>
                        </div>
                        )}
                    </div>
                </div>

                {/* Payment Details */}
                <div className="ad-section">
                    <div className="ad-section-header" style={{ color: '#059669' }}><CreditCard size={16} /> Payment Details</div>
                    <div className="ad-section-body">
                        <div className="ad-info-grid">
                            <InfoItem label="Payment Status" value={
                                <span style={{
                                    padding: '0.15rem 0.5rem', borderRadius: '0.25rem', fontSize: '0.8rem', fontWeight: 600,
                                    background: application.paymentStatus === 'paid' ? '#ecfdf5' : application.paymentStatus === 'cancelled' ? '#fef2f2' : '#fffbeb',
                                    color: application.paymentStatus === 'paid' ? '#059669' : application.paymentStatus === 'cancelled' ? '#dc2626' : '#d97706',
                                }}>
                                    {application.paymentStatus.charAt(0).toUpperCase() + application.paymentStatus.slice(1)}
                                </span>
                            } />
                            <InfoItem label="Payment Date" value={formatDate(application.paymentDate)} />
                        </div>

                        {/* Payment Proof Files */}
                        {application.paymentProof && application.paymentProof.length > 0 ? (
                            <div style={{ marginTop: '1rem' }}>
                                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: '0.5rem' }}>
                                    Payment Proof ({application.paymentProof.length} file{application.paymentProof.length > 1 ? 's' : ''})
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                    {application.paymentProof.map((proof, i) => {
                                        const isPdf = proof.mimeType === 'application/pdf';
                                        const backendUrl = import.meta.env.VITE_API_URL?.replace('/api', '');
                                        const fileUrl = `${backendUrl}/${proof.path}`;
                                        const formatSize = (bytes) => {
                                            if (!bytes) return '';
                                            if (bytes < 1024) return bytes + ' B';
                                            if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
                                            return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
                                        };

                                        return (
                                            <div key={proof._id || i} style={{
                                                display: 'flex', alignItems: 'center', gap: '0.5rem',
                                                padding: '0.5rem 0.75rem', background: '#f0fdf4', border: '1px solid #bbf7d0',
                                                borderRadius: '0.375rem', fontSize: '0.82rem'
                                            }}>
                                                {isPdf ? (
                                                    <FileText size={16} style={{ color: '#dc2626', flexShrink: 0 }} />
                                                ) : (
                                                    <FileText size={16} style={{ color: '#059669', flexShrink: 0 }} />
                                                )}
                                                <div style={{ flex: 1, minWidth: 0 }}>
                                                    <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                        {proof.originalName || proof.fileName}
                                                    </div>
                                                    <div style={{ fontSize: '0.7rem', color: '#6b7280' }}>
                                                        {formatSize(proof.size)}
                                                        {proof.uploadedAt && ` • Uploaded ${formatDateTime(proof.uploadedAt)}`}
                                                    </div>
                                                </div>
                                                <a href={fileUrl} target="_blank" rel="noopener noreferrer"
                                                    style={{
                                                        display: 'flex', alignItems: 'center', gap: '0.25rem',
                                                        padding: '0.25rem 0.5rem', background: '#059669', color: 'white',
                                                        borderRadius: '0.25rem', fontSize: '0.72rem', textDecoration: 'none',
                                                        fontWeight: 500, flexShrink: 0
                                                    }}>
                                                    <Download size={12} /> View
                                                </a>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ) : (
                            application.paymentStatus === 'paid' && (
                                <p style={{ color: '#9ca3af', fontSize: '0.82rem', marginTop: '0.75rem' }}>No payment proof uploaded</p>
                            )
                        )}
                    </div>
                </div>

                {/* Visa Letter Documents */}
                <div className="ad-section">
                    <div className="ad-section-header" style={{ color: '#7c3aed' }}><FileText size={16} /> Visa Letter</div>
                    <div className="ad-section-body">
                        {application.visaLetter && application.visaLetter.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: '0.25rem' }}>
                                    {application.visaLetter.length} file{application.visaLetter.length > 1 ? 's' : ''} uploaded
                                </div>
                                {application.visaLetter.map((doc, i) => {
                                    const backendUrl = import.meta.env.VITE_API_URL?.replace('/api', '');
                                    const fileUrl = `${backendUrl}/${doc.path}`;
                                    const formatSize = (b) => {
                                        if (!b) return '';
                                        if (b < 1024) return b + ' B';
                                        if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
                                        return (b / (1024 * 1024)).toFixed(1) + ' MB';
                                    };
                                    return (
                                        <div key={doc._id || i} style={{
                                            display: 'flex', alignItems: 'center', gap: '0.5rem',
                                            padding: '0.5rem 0.75rem', background: '#faf5ff', border: '1px solid #ddd6fe',
                                            borderRadius: '0.375rem', fontSize: '0.82rem'
                                        }}>
                                            <FileText size={16} style={{ color: '#7c3aed', flexShrink: 0 }} />
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {doc.fileName}
                                                </div>
                                                <div style={{ fontSize: '0.7rem', color: '#6b7280' }}>
                                                    {formatSize(doc.size)}{doc.uploadedAt && ` • Uploaded ${formatDateTime(doc.uploadedAt)}`}
                                                </div>
                                            </div>
                                            <a href={fileUrl} target="_blank" rel="noopener noreferrer"
                                                style={{
                                                    display: 'flex', alignItems: 'center', gap: '0.25rem',
                                                    padding: '0.25rem 0.5rem', background: '#7c3aed', color: 'white',
                                                    borderRadius: '0.25rem', fontSize: '0.72rem', textDecoration: 'none',
                                                    fontWeight: 500, flexShrink: 0
                                                }}>
                                                <Download size={12} /> View
                                            </a>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <p style={{ color: '#9ca3af', fontSize: '0.82rem' }}>No visa letter uploaded yet</p>
                        )}
                    </div>
                </div>

                {/* Offer Letter Documents */}
                <div className="ad-section">
                    <div className="ad-section-header" style={{ color: '#0369a1' }}><FileText size={16} /> Offer Letter</div>
                    <div className="ad-section-body">
                        {application.offerLetter && application.offerLetter.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: '0.25rem' }}>
                                    {application.offerLetter.length} file{application.offerLetter.length > 1 ? 's' : ''} uploaded
                                </div>
                                {application.offerLetter.map((doc, i) => {
                                    const backendUrl = import.meta.env.VITE_API_URL?.replace('/api', '');
                                    const fileUrl = `${backendUrl}/${doc.path}`;
                                    const formatSize = (b) => {
                                        if (!b) return '';
                                        if (b < 1024) return b + ' B';
                                        if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
                                        return (b / (1024 * 1024)).toFixed(1) + ' MB';
                                    };
                                    return (
                                        <div key={doc._id || i} style={{
                                            display: 'flex', alignItems: 'center', gap: '0.5rem',
                                            padding: '0.5rem 0.75rem', background: '#f0f9ff', border: '1px solid #bae6fd',
                                            borderRadius: '0.375rem', fontSize: '0.82rem'
                                        }}>
                                            <FileText size={16} style={{ color: '#0369a1', flexShrink: 0 }} />
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {doc.fileName}
                                                </div>
                                                <div style={{ fontSize: '0.7rem', color: '#6b7280' }}>
                                                    {formatSize(doc.size)}{doc.uploadedAt && ` • Uploaded ${formatDateTime(doc.uploadedAt)}`}
                                                </div>
                                            </div>
                                            <a href={fileUrl} target="_blank" rel="noopener noreferrer"
                                                style={{
                                                    display: 'flex', alignItems: 'center', gap: '0.25rem',
                                                    padding: '0.25rem 0.5rem', background: '#0369a1', color: 'white',
                                                    borderRadius: '0.25rem', fontSize: '0.72rem', textDecoration: 'none',
                                                    fontWeight: 500, flexShrink: 0
                                                }}>
                                                <Download size={12} /> View
                                            </a>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <p style={{ color: '#9ca3af', fontSize: '0.82rem' }}>No offer letter uploaded yet</p>
                        )}
                    </div>
                </div>

                {/* Documents */}
                <div className="ad-section">
                    <div className="ad-section-header"><FileText size={16} /> Uploaded Documents</div>
                    <div className="ad-section-body">
                        {student.documents && Object.keys(student.documents).length > 0 ? (() => {
                            const docEntries = Object.entries(student.documents).filter(([, val]) => {
                                if (!val) return false;
                                if (typeof val === 'string') return val.length > 0;
                                if (typeof val === 'object' && val.path) return true;
                                return false;
                            });
                            const backendUrl = import.meta.env.VITE_API_URL?.replace('/api', '');

                            return docEntries.length > 0 ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                    {docEntries.map(([key, val]) => {
                                        const docPath = typeof val === 'string' ? val : val.path;
                                        const docName = (typeof val === 'object' && val.originalName)
                                            ? val.originalName
                                            : key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                                        const fileUrl = `${backendUrl}/${docPath}`;
                                        const isPdf = docPath.endsWith('.pdf');

                                        return (
                                            <div key={key}
                                                style={{
                                                    display: 'flex', alignItems: 'center', gap: '0.5rem',
                                                    padding: '0.5rem 0.75rem', background: '#f8fafc', borderRadius: '0.375rem',
                                                    border: '1px solid #e5e7eb', fontSize: '0.85rem'
                                                }}>
                                                <FileText size={16} style={{ color: isPdf ? '#dc2626' : '#3b82f6', flexShrink: 0 }} />
                                                <span style={{ flex: 1, fontWeight: 500 }}>{docName}</span>
                                                <a href={fileUrl} target="_blank" rel="noopener noreferrer"
                                                    style={{
                                                        display: 'inline-flex', alignItems: 'center', gap: '0.2rem',
                                                        padding: '0.2rem 0.5rem', background: '#eff6ff', color: '#1e40af',
                                                        border: '1px solid #bfdbfe', borderRadius: '0.25rem',
                                                        fontSize: '0.72rem', fontWeight: 500, textDecoration: 'none', flexShrink: 0
                                                    }}>
                                                    <Download size={11} /> View
                                                </a>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <p style={{ color: '#9ca3af', fontSize: '0.85rem' }}>No documents uploaded</p>
                            );
                        })() : (
                            <p style={{ color: '#9ca3af', fontSize: '0.85rem' }}>No documents uploaded</p>
                        )}
                    </div>
                </div>

                {/* Mail History */}
                {isMultipleUniversityEnabled && user?.role !== ROLES.AGENT && user?.role !== ROLES.AGENT_STAFF && (
                    <div className="ad-section ad-section-full">
                        <div className="ad-section-header"><Mail size={16} /> Mail History</div>
                        <div className="ad-section-body">
                            {mailHistory.length > 0 ? (
                                mailHistory.sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt)).map((mail, i) => (
                                    <div key={mail._id || i} className="ad-mail-item">
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <span className="ad-mail-to">To: {mail.sentTo}</span>
                                            <span className="ad-mail-date">{formatDateTime(mail.sentAt)}</span>
                                        </div>
                                        {mail.subject && (
                                            <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#1f2937', marginTop: '0.25rem' }}>
                                                Subject: {mail.subject}
                                            </div>
                                        )}
                                        {mail.sentByName && (
                                            <div style={{ fontSize: '0.72rem', color: '#6b7280', marginTop: '0.15rem' }}>
                                                Sent by: {mail.sentByName}
                                            </div>
                                        )}
                                        {mail.messageBody && (
                                            <div className="ad-mail-body-preview">{mail.messageBody}</div>
                                        )}
                                        {mail.attachedDocuments?.length > 0 && (
                                            <div style={{ marginTop: '0.5rem' }}>
                                                <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#374151', marginBottom: '0.3rem' }}>
                                                    📎 Attachments ({mail.attachedDocuments.length})
                                                </div>
                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                                                    {mail.attachedDocuments.map((doc, j) => {
                                                        const backendUrl = import.meta.env.VITE_API_URL?.replace('/api', '');
                                                        const fileUrl = `${backendUrl}/${doc.filePath}`;
                                                        return (
                                                            <a key={j} href={fileUrl} target="_blank" rel="noopener noreferrer"
                                                                style={{
                                                                    display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                                                                    padding: '0.3rem 0.6rem', background: '#f0fdf4', border: '1px solid #bbf7d0',
                                                                    borderRadius: '0.3rem', fontSize: '0.72rem', color: '#059669',
                                                                    textDecoration: 'none', fontWeight: 500, cursor: 'pointer',
                                                                    transition: 'all 0.15s'
                                                                }}>
                                                                <FileText size={12} />
                                                                {doc.fileName || doc.documentKey}
                                                            </a>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ))
                            ) : (
                                <p style={{ color: '#9ca3af', fontSize: '0.85rem' }}>No emails sent yet</p>
                            )}
                        </div>
                    </div>
                )}

                {/* Activity Timeline */}
                <div className="ad-section ad-section-full">
                    <div className="ad-section-header"><Clock size={16} /> Activity Timeline</div>
                    <div className="ad-section-body">
                        {timeline.length > 0 ? (
                            <div className="ad-timeline">
                                {timeline.map((entry, i) => (
                                    <div key={entry._id || i} className="ad-timeline-item">
                                        <div className={`ad-timeline-dot ${entry.actionType || 'status'}`} />
                                        <div className="ad-timeline-date">{formatDateTime(entry.changedAt)}</div>
                                        <div className="ad-timeline-text">
                                            {entry.actionType === 'status' && (
                                                <>Status changed: <strong>{entry.oldValue || entry.oldStatus}</strong> → <strong>{entry.newValue || entry.newStatus}</strong></>
                                            )}
                                            {entry.actionType === 'stage' && (
                                                <>Stage changed: <strong>{entry.oldValue}</strong> → <strong>{entry.newValue}</strong></>
                                            )}
                                            {entry.actionType === 'mail' && (
                                                <>{entry.newValue || entry.notes}</>
                                            )}
                                            {!entry.actionType && (
                                                <>{entry.notes || `${entry.oldStatus} → ${entry.newStatus}`}</>
                                            )}
                                        </div>
                                        {entry.changedByName && (
                                            <div className="ad-timeline-by">by {entry.changedByName}</div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p style={{ color: '#9ca3af', fontSize: '0.85rem' }}>No activity recorded yet</p>
                        )}
                    </div>
                </div>
            </div>
        </div >
    );
};

export default ApplicationDetail;
