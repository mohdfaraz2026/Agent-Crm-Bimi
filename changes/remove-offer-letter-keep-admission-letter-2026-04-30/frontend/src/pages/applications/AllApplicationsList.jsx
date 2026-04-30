import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useParams, Link, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
    FileText, Send, Mail, Clock, RefreshCw, Eye, Search, X, ChevronRight, ChevronLeft, Trash2, Upload, Filter, DollarSign, CheckCircle2, Phone, ChevronDown, ChevronUp, Globe, Loader2, Download, RotateCcw
} from 'lucide-react';
import SearchableSelect from '../../components/ui/SearchableSelect';
import PageHeader from '../../components/layout/PageHeader';
import useCountries from '../../hooks/useCountries';
import applicationService from '../../services/applicationService';
import studentService from '../../services/studentService';
import { departmentService } from '../../services/departmentService';
import counsellorService from '../../services/counsellorService';
import { useToast } from '../../components/ui/toast';
import { REQUIRED_STUDENT_DOCUMENTS, ROLES } from '../../utils/constants';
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
import { tw } from './salClassMap';

const PAYMENT_STATUSES = ['unpaid', 'paid', 'cancelled'];

/* ────────────────────────────────────────────── */
/*  Status Update Modal                           */
/* ────────────────────────────────────────────── */
const StatusModal = ({ isOpen, onClose, currentStatus, onSave, loading }) => {
    const [selected, setSelected] = useState(currentStatus);

    useEffect(() => { setSelected(currentStatus); }, [currentStatus]);

    if (!isOpen) return null;

    const colors = {
        unpaid: { bg: 'bg-amber-50', border: 'border-amber-300', text: 'text-amber-700', ring: 'ring-amber-400' },
        paid: { bg: 'bg-emerald-50', border: 'border-emerald-300', text: 'text-emerald-700', ring: 'ring-emerald-400' },
        cancelled: { bg: 'bg-red-50', border: 'border-red-300', text: 'text-red-700', ring: 'ring-red-400' },
    };

    return (
        <div className={tw("sal-modal-overlay")} onClick={onClose}>
            <div className={tw("sal-modal")} onClick={e => e.stopPropagation()}>
                <div className={tw("sal-modal-header")}>
                    <DollarSign size={20} />
                    <h3>Update Payment Status</h3>
                    <button onClick={onClose} className={tw("sal-modal-close")}><X size={18} /></button>
                </div>
                <div className={tw("sal-modal-body")}>
                    <div className={tw("sal-status-options")}>
                        {PAYMENT_STATUSES.map(s => {
                            const c = colors[s];
                            return (
                                <button key={s}
                                    className={tw(`sal-status-option ${c.bg} ${c.border} ${c.text} ${selected === s ? `ring-2 ${c.ring} shadow-md` : 'opacity-75'}`)}
                                    onClick={() => setSelected(s)}>
                                    {selected === s && <CheckCircle2 size={16} />}
                                    {s.charAt(0).toUpperCase() + s.slice(1)}
                                </button>
                            );
                        })}
                    </div>
                </div>
                <div className={tw("sal-modal-footer")}>
                    <button onClick={onClose} className={tw("sal-btn-secondary")} disabled={loading}>Cancel</button>
                    <button onClick={() => onSave(selected)} className={tw("sal-btn-primary")} disabled={loading || selected === currentStatus}>
                        {loading ? 'Saving...' : 'Save'}
                    </button>
                </div>
            </div>
        </div>
    );
};

/* ────────────────────────────────────────────── */
/*  Stage Update Modal (Dynamic from DB)          */
/* ────────────────────────────────────────────── */
const StageModal = ({ isOpen, onClose, currentStageRef, currentSubStageRef, onSave, loading }) => {
    const [stages, setStages] = useState([]);
    const [loadingStages, setLoadingStages] = useState(false);
    const [selectedStageId, setSelectedStageId] = useState(currentStageRef || '');
    const [selectedSubStageId, setSelectedSubStageId] = useState(currentSubStageRef || '');
    const [lockNotice, setLockNotice] = useState('');

    useEffect(() => {
        setSelectedStageId(currentStageRef || '');
        setSelectedSubStageId(currentSubStageRef || '');
    }, [currentStageRef, currentSubStageRef]);

    useEffect(() => {
        if (!isOpen) return;
        setLoadingStages(true);
        import('../../services/stageService').then(({ stageService }) => {
            stageService.getStagesWithSubStages()
                .then(res => setStages(res.data || []))
                .catch(() => setStages([]))
                .finally(() => setLoadingStages(false));
        });
    }, [isOpen]);

    if (!isOpen) return null;

    const selectedStage = stages.find(s => s._id === selectedStageId);
    const hasSubStages = selectedStage && selectedStage.subStages && selectedStage.subStages.length > 0;

    const currentStageId = (currentStageRef?._id || currentStageRef || '').toString();
    const currentSubStageId = (currentSubStageRef?._id || currentSubStageRef || '').toString();
    const currentSavedIndex = stages.findIndex((s) => s._id?.toString() === currentStageId);
    const currentSavedStage = stages[currentSavedIndex];
    const currentSavedSubStages = currentSavedStage?.subStages || [];
    const savedSubStageIndex = currentSavedSubStages.findIndex((ss) => ss._id?.toString() === currentSubStageId);

    const selectedStageIndex = stages.findIndex((s) => s._id?.toString() === selectedStageId?.toString());
    const isSelectingCurrentStage = selectedStageIndex === currentSavedIndex;

    const getPosition = (stageId, subStageId) => {
        const stageIndex = stages.findIndex((s) => s._id?.toString() === stageId?.toString());
        if (stageIndex < 0) return -1;

        const stage = stages[stageIndex];
        const subStages = stage?.subStages || [];
        const subIndex = subStageId
            ? subStages.findIndex((sub) => sub._id?.toString() === subStageId?.toString())
            : -1;

        const subOffset = subIndex >= 0 ? subIndex + 1 : 0;
        return (stageIndex * 1000) + subOffset;
    };

    const currentPosition = getPosition(currentStageId, currentSubStageId);
    const selectedPosition = getPosition(selectedStageId, selectedSubStageId);

    const isStageDisabled = (i) => currentSavedIndex >= 0 && i < currentSavedIndex;
    const isSubStageDisabled = (si) => isSelectingCurrentStage && savedSubStageIndex >= 0 && si < savedSubStageIndex;
    const isBackwardSelection =
        currentPosition >= 0 &&
        selectedPosition >= 0 &&
        selectedPosition < currentPosition;

    const canSave = !!selectedStageId && !isBackwardSelection;

    const handleLockedStageClick = () => {
        setLockNotice('Backward stage movement is not allowed. You can only move forward.');
        setTimeout(() => setLockNotice(''), 3500);
    };

    const handleLockedSubClick = () => {
        setLockNotice('Backward sub-stage movement is not allowed. You can only move forward.');
        setTimeout(() => setLockNotice(''), 3500);
    };

    return (
        <div className={tw("sal-modal-overlay")} onClick={onClose}>
            <div className={tw("sal-modal sal-modal-wide")} onClick={e => e.stopPropagation()}
                style={{ maxWidth: '520px' }}>
                <div className={tw("sal-modal-header")}>
                    <Clock size={20} />
                    <h3>Update Application Stage</h3>
                    <button onClick={onClose} className={tw("sal-modal-close")}><X size={18} /></button>
                </div>
                <div className={tw("sal-modal-body")}>
                    {loadingStages ? (
                        <div style={{ textAlign: 'center', padding: '2rem', color: '#6b7280' }}>
                            <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 0.5rem' }} />
                            <p>Loading stages...</p>
                        </div>
                    ) : stages.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '2rem', color: '#9ca3af' }}>
                            <p>No stages configured. Please add stages in Application Lifecycle settings.</p>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            {/* Stage Selection */}
                            <div>
                                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '0.5rem' }}>
                                    Select Stage
                                </label>
                                <p style={{ fontSize: '0.74rem', color: '#6b7280', marginBottom: '0.45rem' }}>
                                    Note: You can jump forward to any stage/sub-stage, but cannot move backward.
                                </p>
                                <div className={tw("sal-stage-grid")}>
                                    {stages.map((s, i) => {
                                        const disabled = isStageDisabled(i);
                                        const isSelected = selectedStageId === s._id;
                                        return (
                                            <button key={s._id}
                                                className={tw(`sal-stage-option ${isSelected ? 'sal-stage-active' : ''}`)}
                                                onClick={() => {
                                                    if (disabled) { handleLockedStageClick(); return; }
                                                    setSelectedStageId(s._id);
                                                    setSelectedSubStageId('');
                                                }}
                                                type="button">
                                                <span className={tw("sal-stage-num")}>#{i + 1}</span>
                                                <span className={tw("sal-stage-label")}>{s.name}</span>
                                                {s.subStages && s.subStages.length > 0 && (
                                                    <span style={{ fontSize: '0.65rem', color: isSelected ? 'rgba(255,255,255,0.8)' : '#9ca3af', marginLeft: 'auto' }}>
                                                        {s.subStages.length} sub
                                                    </span>
                                                )}
                                                {isSelected && <CheckCircle2 size={14} className={tw("sal-stage-check")} />}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Lock notice */}
                            {lockNotice && (
                                <div style={{
                                    padding: '0.6rem 0.85rem', borderRadius: '0.5rem',
                                    background: '#fef3c7', border: '1px solid #fcd34d',
                                    color: '#92400e', fontSize: '0.78rem', fontWeight: 500,
                                    display: 'flex', alignItems: 'center', gap: '0.4rem'
                                }}>
                                    ⚠️ {lockNotice}
                                </div>
                            )}
                            {/* Sub-stage Selection (appears only if selected stage has sub-stages) */}
                            {hasSubStages && selectedStage && (
                                <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: '1rem' }}>
                                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '0.5rem' }}>
                                        Select Sub-Stage <span style={{ color: '#9ca3af', fontWeight: 400, fontSize: '0.7rem' }}>(optional)</span>
                                        <span style={{ color: '#9ca3af', fontWeight: 400, textTransform: 'none', fontSize: '0.7rem', marginLeft: '0.5rem' }}>
                                            (inside: {selectedStage.name})
                                        </span>
                                    </label>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                        {selectedStage.subStages.map((sub, si) => {
                                            const subDisabled = isSubStageDisabled(si);
                                            const isSelectedSub = selectedSubStageId === sub._id;
                                            return (
                                                <button key={sub._id}
                                                    type="button"
                                                    onClick={() => {
                                                        if (subDisabled) { handleLockedSubClick(); return; }
                                                        setSelectedSubStageId(sub._id);
                                                    }}
                                                    style={{
                                                        display: 'flex', alignItems: 'center', gap: '0.75rem',
                                                        padding: '0.6rem 1rem', borderRadius: '0.5rem', border: '1.5px solid',
                                                        borderColor: isSelectedSub ? '#2563eb' : '#e5e7eb',
                                                        background: isSelectedSub ? '#eff6ff' : 'white',
                                                        color: isSelectedSub ? '#1d4ed8' : '#374151',
                                                        fontWeight: isSelectedSub ? 600 : 400,
                                                        cursor: 'pointer', textAlign: 'left', transition: 'all 0.15s'
                                                    }}>
                                                    <span style={{
                                                        width: '20px', height: '20px', borderRadius: '4px',
                                                        background: selectedSubStageId === sub._id ? '#2563eb' : '#f3f4f6',
                                                        color: selectedSubStageId === sub._id ? 'white' : '#6b7280',
                                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                        fontSize: '0.65rem', fontWeight: 700, flexShrink: 0
                                                    }}>
                                                        {si + 1}
                                                    </span>
                                                    <span style={{ fontSize: '0.875rem' }}>{sub.name}</span>
                                                    {selectedSubStageId === sub._id && <CheckCircle2 size={16} style={{ marginLeft: 'auto', color: '#2563eb' }} />}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
                <div className={tw("sal-modal-footer")}>
                    <button onClick={onClose} className={tw("sal-btn-secondary")} disabled={loading}>Cancel</button>
                    <button
                        onClick={() => onSave(selectedStageId, selectedSubStageId || null)}
                        className={tw("sal-btn-primary")}
                        disabled={loading || !canSave}>
                        {loading ? 'Saving...' : 'Save Stage'}
                    </button>
                </div>
            </div>
        </div>
    );
};

/* ────────────────────────────────────────────── */
/*  Send Mail Modal                               */
/* ────────────────────────────────────────────── */
const DEFAULT_GREETING = 'Dear Sir/Madam';
const DEFAULT_MESSAGE = `Greetings from Britannica Overseas Education,
Hope you are doing well. Kindly pursue the applicant information attached and eligibility of the applicant to issue admission letter. Feel free to contact us for further information. Expecting to listen from you at the earliest.`;
const DEFAULT_FOOTER = `With Best Regards,

Aman Ahlawat
Director
Britannica Overseas Education

Ramada Dua Sentral Plaza, Jalan Tun Sambanthan, 50470, Kuala Lumpur, Malaysia
B-16, GF, Mayfield Garden, Sector-50, Gurgaon, Haryana, India

Hand Phone: +60-104306704, +91-9870406867
WeChat, Kakao Talk: +60-104306704
Facebook page: https://www.facebook.com/educationmalaysia.in`;

const getDocumentValueUrl = (value) => {
    if (!value) return '';
    if (typeof value === 'string') return value.trim();
    if (typeof value === 'object') {
        return String(
            value.documentUrl || value.path || value.url || value.filePath || value.previewUrl || ''
        ).trim();
    }
    return '';
};

const getDocumentDisplayName = (key, value) => {
    if (value && typeof value === 'object') {
        const originalName = String(value.originalName || value.fileName || value.name || '').trim();
        if (originalName) return originalName;
    }

    return REQUIRED_STUDENT_DOCUMENTS.find((doc) => doc.key === key)?.label ||
        key.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
};

const getResolvedStudentPayload = (payload) => {
    if (!payload) return null;
    if (payload.student) return payload.student;
    if (payload.data?.student) return payload.data.student;
    if (payload.data && !payload.data.student && typeof payload.data === 'object') return payload.data;
    return payload;
};

const normalizeStudentDocuments = (documents) => {
    if (!documents) return {};
    if (documents instanceof Map) {
        return Object.fromEntries(documents.entries());
    }
    if (Array.isArray(documents)) {
        return documents.reduce((acc, item, index) => {
            if (Array.isArray(item) && item.length >= 2) {
                acc[item[0]] = item[1];
            } else if (item && typeof item === 'object' && item.key) {
                acc[item.key] = item.value ?? item.document ?? item.url ?? item.documentUrl ?? item.path ?? item;
            } else {
                acc[`document_${index + 1}`] = item;
            }
            return acc;
        }, {});
    }
    return typeof documents === 'object' ? documents : {};
};

// Added import at the top of the file in the next step, assuming it's done or we'll add it along with the component updates.
const SendMailModal = ({ isOpen, onClose, application, student, onSend, loading }) => {
    const [form, setForm] = useState({
        sentTo: '', cc: '', greeting: DEFAULT_GREETING, messageBody: DEFAULT_MESSAGE, footer: DEFAULT_FOOTER
    });
    const [selectedDocs, setSelectedDocs] = useState([]);
    const [mailSignatures, setMailSignatures] = useState([]);
    const [selectedSignatureId, setSelectedSignatureId] = useState('');
    const [isLoadingSignatures, setIsLoadingSignatures] = useState(false);
    const [resolvedStudent, setResolvedStudent] = useState(getResolvedStudentPayload(student));
    const [loadingStudentDocs, setLoadingStudentDocs] = useState(false);

    useEffect(() => {
        setResolvedStudent(getResolvedStudentPayload(student));
    }, [student]);

    useEffect(() => {
        if (!isOpen || !student?._id) return;

        let isMounted = true;

        const fetchStudentDocuments = async () => {
            try {
                setLoadingStudentDocs(true);
                const response = await studentService.getStudentById(student._id);
                const latestStudent = getResolvedStudentPayload(response);
                if (isMounted && latestStudent) {
                    setResolvedStudent(latestStudent);
                }
            } catch (error) {
                console.error('Failed to load latest student documents:', error);
            } finally {
                if (isMounted) {
                    setLoadingStudentDocs(false);
                }
            }
        };

        fetchStudentDocuments();

        return () => {
            isMounted = false;
        };
    }, [isOpen, student?._id]);

    // Fetch signatures when modal opens
    useEffect(() => {
        if (isOpen) {
            fetchSignatures();
        }
    }, [isOpen]);

    const fetchSignatures = async () => {
        try {
            setIsLoadingSignatures(true);
            // Dynamic import or assume it's imported at the top (will fix imports in a separate call)
            const { default: mailSignatureService } = await import('../../services/mailSignatureService');
            const response = await mailSignatureService.getSignatures();
            const fetchedSigs = response.data || [];
            setMailSignatures(fetchedSigs);

            // Find active signature
            const activeSig = fetchedSigs.find(s => s.isActive);
            if (activeSig) {
                setSelectedSignatureId(activeSig._id);
                // We'll update the form footer in the other useEffect
            }
        } catch (error) {
            console.error('Failed to fetch mail signatures:', error);
        } finally {
            setIsLoadingSignatures(false);
        }
    };

    useEffect(() => {
        if (isOpen && application) {
            setForm(prev => ({
                ...prev,
                sentTo: application.universityEmail || '',
                cc: application.universityCC || '',
                greeting: DEFAULT_GREETING,
                messageBody: DEFAULT_MESSAGE,
                // footer is handled separately now based on signature selection
            }));
            setSelectedDocs([]);
        }
    }, [isOpen, application, student]);

    // Handle Signature Selection Change
    useEffect(() => {
        if (!isOpen) return;

        if (selectedSignatureId === 'default' || !selectedSignatureId) {
            setForm(prev => ({ ...prev, footer: DEFAULT_FOOTER }));
            return;
        }

        const sig = mailSignatures.find(s => s._id === selectedSignatureId);
        if (sig && sig.signatureContent) {
            setForm(prev => ({ ...prev, footer: sig.signatureContent }));
        }
    }, [selectedSignatureId, mailSignatures, isOpen]);

    if (!isOpen) return null;

    // Extract student documents — handle both string paths AND object {path, originalName}
    const studentDocs = normalizeStudentDocuments(resolvedStudent?.documents || student?.documents);
    const docEntries = Object.entries(studentDocs).filter(([, val]) => Boolean(getDocumentValueUrl(val)));

    const toggleDoc = (key) => {
        setSelectedDocs(prev =>
            prev.includes(key) ? prev.filter(d => d !== key) : [...prev, key]
        );
    };

    const selectAllDocs = () => {
        if (selectedDocs.length === docEntries.length) {
            setSelectedDocs([]);
        } else {
            setSelectedDocs(docEntries.map(([key]) => key));
        }
    };

    const handleSubmit = () => {
        onSend({
            sentTo: form.sentTo,
            cc: form.cc,
            greeting: form.greeting,
            messageBody: form.messageBody,
            footer: form.footer,
            attachedDocumentKeys: selectedDocs
        });
    };

    return (
        <div className={tw("sal-modal-overlay")} onClick={onClose}>
            <div className={tw("sal-modal sal-modal-large")} onClick={e => e.stopPropagation()}
                style={{ maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                <div className={tw("sal-modal-header sal-mail-header")}>
                    <Mail size={20} />
                    <h3 style={{color:'white'}}>Send Application Email</h3>
                    <button onClick={onClose} className={tw("sal-modal-close")}><X size={18} /></button>
                </div>
                <div className={tw("sal-modal-body sal-mail-body")} style={{ overflowY: 'auto', flex: 1 }}>
                    <div className={tw("sal-mail-grid")}>
                        <div className={tw("sal-mail-field")}>
                            <label>Send To *</label>
                            <input type="email" value={form.sentTo}
                                onChange={e => setForm({ ...form, sentTo: e.target.value })}
                                placeholder="recipient@email.com" />
                        </div>
                        <div className={tw("sal-mail-field")}>
                            <label>CC</label>
                            <input type="text" value={form.cc}
                                onChange={e => setForm({ ...form, cc: e.target.value })}
                                placeholder="cc@email.com" />
                        </div>
                    </div>
                    <div className={tw("sal-mail-field")}>
                        <label>Greeting</label>
                        <input type="text" value={form.greeting}
                            onChange={e => setForm({ ...form, greeting: e.target.value })}
                            placeholder="Dear Sir/Madam" />
                    </div>
                    <div className={tw("sal-mail-field sal-mail-full")}>
                        <label>Message Body *</label>
                        <textarea rows={4} value={form.messageBody}
                            onChange={e => setForm({ ...form, messageBody: e.target.value })}
                            placeholder="Type your message here..." />
                    </div>

                    {/* Auto-injected Info */}
                    <div style={{
                        padding: '0.5rem 0.8rem', background: '#eff6ff', border: '1px solid #bfdbfe',
                        borderRadius: '0.375rem', fontSize: '0.72rem', color: '#1e40af', lineHeight: '1.4'
                    }}>
                        <strong>ℹ️ Auto-included:</strong> Program details, Student personal info, Address & Education summary tables.
                    </div>

                    {/* Signature Selection */}
                    <div className={tw("sal-mail-field sal-mail-full")}>
                        <label>Select Template Signature</label>
                        <select
                            value={selectedSignatureId}
                            onChange={(e) => setSelectedSignatureId(e.target.value)}
                            disabled={isLoadingSignatures}
                            style={{
                                width: '100%', padding: '0.5rem 0.75rem',
                                border: '1px solid #e2e8f0', borderRadius: '0.375rem',
                                fontSize: '0.875rem', color: '#374151',
                                backgroundColor: isLoadingSignatures ? '#f3f4f6' : 'white'
                            }}
                        >
                            <option value="default">Default System Signature</option>
                            {mailSignatures.map(sig => (
                                <option key={sig._id} value={sig._id}>
                                    {sig.name}
                                </option>
                            ))}
                        </select>
                        {isLoadingSignatures && <p style={{ fontSize: '0.7rem', color: '#6b7280', marginTop: '4px' }}>Loading signatures...</p>}
                    </div>

                    {/* Document Attachments */}
                    <div className={tw("sal-mail-docs")} style={{ border: '1px solid #e2e8f0', borderRadius: '0.5rem', padding: '0.75rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                            <h4 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.85rem' }}>
                                <FileText size={16} /> Attach Documents
                                <span style={{ fontSize: '0.7rem', color: '#9ca3af', fontWeight: 400 }}>
                                    ({docEntries.length} available)
                                </span>
                            </h4>
                            {docEntries.length > 0 && (
                                <button onClick={selectAllDocs}
                                    style={{
                                        background: 'none', border: '1px solid #d1d5db', borderRadius: '0.25rem',
                                        padding: '0.2rem 0.5rem', fontSize: '0.72rem', cursor: 'pointer', color: '#4b5563'
                                    }}>
                                    {selectedDocs.length === docEntries.length ? 'Deselect All' : 'Select All'}
                                </button>
                            )}
                        </div>
                        {docEntries.length > 0 ? (
                            <>
                                <div className={tw("sal-doc-list")}>
                                    {docEntries.map(([key, val]) => (
                                        <label key={key} className={tw(`sal-doc-item ${selectedDocs.includes(key) ? 'sal-doc-selected' : ''}`)}>
                                            <input type="checkbox" checked={selectedDocs.includes(key)}
                                                onChange={() => toggleDoc(key)} />
                                            <span>{getDocumentDisplayName(key, val)}</span>
                                        </label>
                                    ))}
                                </div>
                                {selectedDocs.length > 0 && (
                                    <p style={{ fontSize: '0.72rem', color: 'var(--color-primary-600)', margin: '0.35rem 0 0' }}>
                                        ✓ {selectedDocs.length} document(s) will be attached to the email
                                    </p>
                                )}
                            </>
                        ) : loadingStudentDocs ? (
                            <p style={{ fontSize: '0.8rem', color: '#6b7280', margin: '0.25rem 0 0' }}>Loading linked student documents...</p>
                        ) : (
                            <p style={{ fontSize: '0.8rem', color: '#9ca3af', margin: '0.25rem 0 0' }}>No documents uploaded for this student</p>
                        )}
                    </div>
                </div>
                <div className={tw("sal-modal-footer")}>
                    <button onClick={onClose} className={tw("sal-btn-secondary")} disabled={loading}>Cancel</button>
                    <button onClick={handleSubmit} className={tw("sal-btn-send")}
                        disabled={loading || !form.sentTo || !form.messageBody}>
                        {loading ? 'Sending...' : <><Send size={16} /> Send Email</>}
                    </button>
                </div>
            </div>
        </div>
    );
};

/* ────────────────────────────────────────────── */
/*  Payment Modal                                  */
/* ────────────────────────────────────────────── */
const PaymentModal = ({ isOpen, onClose, onSave, loading }) => {
    const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
    const [files, setFiles] = useState([]);
    const [notes, setNotes] = useState('');

    useEffect(() => {
        if (isOpen) {
            setPaymentDate(new Date().toISOString().split('T')[0]);
            setFiles([]);
            setNotes('');
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleFileChange = (e) => {
        const selected = Array.from(e.target.files);
        if (files.length + selected.length > 5) {
            alert('Maximum 5 files allowed');
            return;
        }
        setFiles(prev => [...prev, ...selected]);
    };

    const removeFile = (index) => {
        setFiles(prev => prev.filter((_, i) => i !== index));
    };

    const handleSubmit = () => {
        const formData = new FormData();
        formData.append('paymentDate', paymentDate);
        if (notes) formData.append('notes', notes);
        files.forEach(f => formData.append('paymentProof', f));
        onSave(formData);
    };

    const formatSize = (bytes) => {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    };

    return (
        <div className={tw("sal-modal-overlay")} onClick={onClose}>
            <div className={tw("sal-modal sal-modal-wide")} onClick={e => e.stopPropagation()}>
                <div className={tw("sal-modal-header")} style={{ background: 'var(--color-primary-600)', color: 'white', border: 'none' }}>
                    <FileText size={20} />
                    <h3 style={{color:'white'}}>Upload Invoice</h3>
                    <button onClick={onClose} className={tw("sal-modal-close")} style={{ color: 'rgba(255,255,255,0.7)' }}><X size={18} /></button>
                </div>
                <div className={tw("sal-modal-body")} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {/* Payment Date */}
                    <div className={tw("sal-mail-field")}>
                        <label>Invoice Date *</label>
                        <input type="date" value={paymentDate}
                            onChange={e => setPaymentDate(e.target.value)}
                            style={{ padding: '0.5rem 0.75rem', border: '1px solid #e2e8f0', borderRadius: '0.375rem', fontSize: '0.875rem' }} />
                    </div>

                    {/* Notes */}
                    <div className={tw("sal-mail-field")}>
                        <label>Notes</label>
                        <input type="text" value={notes}
                            onChange={e => setNotes(e.target.value)}
                            placeholder="e.g. Invoice #1234, Bank transfer"
                            style={{ padding: '0.5rem 0.75rem', border: '1px solid #e2e8f0', borderRadius: '0.375rem', fontSize: '0.875rem' }} />
                    </div>

                    {/* File Upload */}
                    <div className={tw("sal-mail-docs")}>
                        <h4><Upload size={16} /> Invoice Proof (Photo / PDF)</h4>
                        <p style={{ fontSize: '0.72rem', color: '#9ca3af', marginBottom: '0.5rem' }}>Max 5 files • JPG, PNG, PDF • 10MB each</p>
                        <label style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                            padding: '1rem', border: '2px dashed #d1d5db', borderRadius: '0.5rem',
                            cursor: 'pointer', color: '#6b7280', fontSize: '0.85rem',
                            transition: 'all 0.15s', background: 'white'
                        }}>
                            <Upload size={18} />
                            <span>Click to upload files</span>
                            <input type="file" multiple accept=".jpg,.jpeg,.png,.pdf"
                                onChange={handleFileChange} style={{ display: 'none' }} />
                        </label>

                        {/* File list */}
                        {files.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.5rem' }}>
                                {files.map((f, i) => (
                                    <div key={i} style={{
                                        display: 'flex', alignItems: 'center', gap: '0.5rem',
                                        padding: '0.4rem 0.6rem', background: 'var(--color-primary-50)', border: '1px solid var(--color-primary-200)',
                                        borderRadius: '0.375rem', fontSize: '0.8rem'
                                    }}>
                                        <FileText size={14} style={{ color: 'var(--color-primary-600)', flexShrink: 0 }} />
                                        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                                        <span style={{ color: '#6b7280', fontSize: '0.72rem', flexShrink: 0 }}>{formatSize(f.size)}</span>
                                        <button onClick={() => removeFile(i)} style={{
                                            background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626', padding: '0.15rem'
                                        }}><X size={14} /></button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
                <div className={tw("sal-modal-footer")}>
                    <button onClick={onClose} className={tw("sal-btn-secondary")} disabled={loading}>Cancel</button>
                    <button onClick={handleSubmit} className={tw("sal-btn-primary")}
                        style={{ background: 'var(--color-primary-600)' }}
                        disabled={loading || !paymentDate}>
                        {loading ? 'Saving...' : 'Upload Validation'}
                    </button>
                </div>
            </div>
        </div>
    );
};

/* ────────────────────────────────────────────── */
/*  Visa Letter Upload Modal                      */
/* ────────────────────────────────────────────── */
const VisaLetterModal = ({ isOpen, onClose, onSave, loading }) => {
    const [files, setFiles] = useState([]);
    const [sendToStudent, setSendToStudent] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setFiles([]);
            setSendToStudent(false);
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleFileChange = (e) => {
        const selected = Array.from(e.target.files);
        if (files.length + selected.length > 5) { alert('Maximum 5 files allowed'); return; }
        setFiles(prev => [...prev, ...selected]);
    };

    const removeFile = (index) => setFiles(prev => prev.filter((_, i) => i !== index));

    const handleSubmit = () => {
        const formData = new FormData();
        files.forEach(f => formData.append('visaLetter', f));
        formData.append('sendToStudent', String(sendToStudent));
        onSave(formData);
    };

    const formatSize = (bytes) => {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    };

    return (
        <div className={tw("sal-modal-overlay")} onClick={onClose}>
            <div className={tw("sal-modal sal-modal-wide")} onClick={e => e.stopPropagation()}>
                <div className={tw("sal-modal-header")} style={{ background: 'var(--color-primary-600)', color: 'white', border: 'none' }}>
                    <FileText size={20} />
                    <h3 style={{color:'white'}}>Upload Visa Letter</h3>
                    <button onClick={onClose} className={tw("sal-modal-close")} style={{ color: 'rgba(255,255,255,0.7)' }}><X size={18} /></button>
                </div>
                <div className={tw("sal-modal-body")} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div className={tw("sal-mail-docs")}>
                        <h4><Upload size={16} /> Visa Letter (Photo / PDF)</h4>
                        <p style={{ fontSize: '0.72rem', color: '#9ca3af', marginBottom: '0.5rem' }}>Max 5 files • JPG, PNG, PDF • 10MB each</p>
                        <label style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                            padding: '1rem', border: '2px dashed #d1d5db', borderRadius: '0.5rem',
                            cursor: 'pointer', color: '#6b7280', fontSize: '0.85rem',
                            transition: 'all 0.15s', background: 'white'
                        }}>
                            <Upload size={18} /><span>Click to upload visa letter</span>
                            <input type="file" multiple accept=".jpg,.jpeg,.png,.pdf" onChange={handleFileChange} style={{ display: 'none' }} />
                        </label>
                        {files.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.5rem' }}>
                                {files.map((f, i) => (
                                    <div key={i} style={{
                                        display: 'flex', alignItems: 'center', gap: '0.5rem',
                                        padding: '0.4rem 0.6rem', background: 'var(--color-primary-50)', border: '1px solid var(--color-primary-200)',
                                        borderRadius: '0.375rem', fontSize: '0.8rem'
                                    }}>
                                        <FileText size={14} style={{ color: 'var(--color-primary-600)', flexShrink: 0 }} />
                                        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                                        <span style={{ color: '#6b7280', fontSize: '0.72rem', flexShrink: 0 }}>{formatSize(f.size)}</span>
                                        <button onClick={() => removeFile(i)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626', padding: '0.15rem' }}><X size={14} /></button>
                                    </div>
                                ))}
                            </div>
                        )}

                    </div>
                    <label style={{
                        marginTop: '0.5rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.7rem',
                        fontSize: '0.95rem',
                        color: '#1f2937',
                        fontWeight: 600,
                        cursor: 'pointer'
                    }}>
                        <input
                            type="checkbox"
                            checked={sendToStudent}
                            onChange={(e) => setSendToStudent(e.target.checked)}
                            style={{ width: '20px', height: '20px', cursor: 'pointer' }}
                        />
                        Send to student
                    </label>
                </div>
                <div className={tw("sal-modal-footer")}>
                    <button onClick={onClose} className={tw("sal-btn-secondary")} disabled={loading}>Cancel</button>
                    <button onClick={handleSubmit} className={tw("sal-btn-primary")}
                        style={{ background: 'var(--color-primary-600)' }}
                        disabled={loading || files.length === 0}>
                        {loading ? 'Uploading...' : 'Upload Visa Letter'}
                    </button>
                </div>
            </div>
        </div>
    );
};

/* ────────────────────────────────────────────── */
/*  Admission Letter Upload Modal                  */
/* ────────────────────────────────────────────── */
const AdmissionLetterModal = ({ isOpen, onClose, onSave, loading, app }) => {
    const [files, setFiles] = useState([]);
    const [sendToStudent, setSendToStudent] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setFiles([]);
            setSendToStudent(false);
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleFileChange = (e) => {
        const selected = Array.from(e.target.files);
        if (files.length + selected.length > 5) { alert('Maximum 5 files allowed'); return; }
        setFiles(prev => [...prev, ...selected]);
    };

    const removeFile = (index) => setFiles(prev => prev.filter((_, i) => i !== index));

    const handleSubmit = () => {
        const formData = new FormData();
        files.forEach(f => formData.append('admissionLetter', f));
        formData.append('sendToStudent', String(sendToStudent));
        onSave(formData);
    };

    const formatSize = (bytes) => {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    };

    return (
        <div className={tw("sal-modal-overlay")} onClick={onClose}>
            <div className={tw("sal-modal sal-modal-wide")} onClick={e => e.stopPropagation()}>
                <div className={tw("sal-modal-header")} style={{ background: '#0369a1', color: 'white', border: 'none' }}>
                    <FileText size={20} />
                    <h3 style={{color:'white'}}>Upload Admission Letter</h3>
                    <button onClick={onClose} className={tw("sal-modal-close")} style={{ color: 'rgba(255,255,255,0.7)' }}><X size={18} /></button>
                </div>
                <div className={tw("sal-modal-body")} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

                    {/* Render previously uploaded documents if they exist */}
                    {app?.admissionLetter?.length > 0 && (
                        <div style={{ padding: '0.75rem', background: '#f0f9ff', borderRadius: '0.5rem', border: '1px solid #bae6fd' }}>
                            <h4 style={{ fontSize: '0.85rem', color: '#0369a1', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                <CheckCircle2 size={16} /> Currently Uploaded Documents
                            </h4>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                {app.admissionLetter.map((f, i) => (
                                    <a key={i} href={`${import.meta.env.VITE_API_URL?.replace('/api', '')}/${f.path}`} 
                                        target="_blank" rel="noopener noreferrer"
                                        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: '#0284c7', textDecoration: 'none' }}
                                        className="hover:underline"
                                    >
                                        <Download size={14} /> Download File {i + 1}
                                    </a>
                                ))}
                            </div>
                        </div>
                    )}
                    <div className={tw("sal-mail-docs")}>
                        <h4><Upload size={16} /> Admission Letter (Photo / PDF)</h4>
                        <p style={{ fontSize: '0.72rem', color: '#9ca3af', marginBottom: '0.5rem' }}>Max 5 files • JPG, PNG, PDF • 10MB each</p>
                        <label style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                            padding: '1rem', border: '2px dashed #d1d5db', borderRadius: '0.5rem',
                            cursor: 'pointer', color: '#6b7280', fontSize: '0.85rem',
                            transition: 'all 0.15s', background: 'white'
                        }}>
                            <Upload size={18} /><span>Click to upload admission letter</span>
                            <input type="file" multiple accept=".jpg,.jpeg,.png,.pdf" onChange={handleFileChange} style={{ display: 'none' }} />
                        </label>
                        {files.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.5rem' }}>
                                {files.map((f, i) => (
                                    <div key={i} style={{
                                        display: 'flex', alignItems: 'center', gap: '0.5rem',
                                        padding: '0.4rem 0.6rem', background: '#f0f9ff', border: '1px solid #bae6fd',
                                        borderRadius: '0.375rem', fontSize: '0.8rem'
                                    }}>
                                        <FileText size={14} style={{ color: '#0369a1', flexShrink: 0 }} />
                                        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                                        <span style={{ color: '#6b7280', fontSize: '0.72rem', flexShrink: 0 }}>{formatSize(f.size)}</span>
                                        <button onClick={() => removeFile(i)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626', padding: '0.15rem' }}><X size={14} /></button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    <label style={{
                        marginTop: '0.5rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.7rem',
                        fontSize: '0.95rem',
                        color: '#1f2937',
                        fontWeight: 600,
                        cursor: 'pointer'
                    }}>
                        <input
                            type="checkbox"
                            checked={sendToStudent}
                            onChange={(e) => setSendToStudent(e.target.checked)}
                            style={{ width: '20px', height: '20px', cursor: 'pointer' }}
                        />
                        Send to student
                    </label>
                </div>
                <div className={tw("sal-modal-footer")}>
                    <button onClick={onClose} className={tw("sal-btn-secondary")} disabled={loading}>Cancel</button>
                    <button onClick={handleSubmit} className={tw("sal-btn-primary")}
                        style={{ background: '#0369a1' }}
                        disabled={loading || files.length === 0}>
                        {loading ? 'Uploading...' : 'Upload Validation'}
                    </button>
                </div>
            </div>
        </div>
    );
};


const AllApplicationsList = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { departmentId } = useParams();
    const { success, error: showError } = useToast();
    const { user } = useSelector((state) => state.auth);
    const isTrashView = location.pathname === '/applications/trash';
    const canManageCounsellorAssignment = !isTrashView && (user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN);
    const showAssignedCounsellorColumn = !isTrashView && (user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN);
    const isMultipleUniversityEnabled =
        String(import.meta.env.VITE_MULTIPLE_UNIVERSITY || "")
            .trim()
            .toLowerCase() === "true";
    const showMailColumns = !isTrashView && isMultipleUniversityEnabled && user?.role !== ROLES.AGENT && user?.role !== ROLES.AGENT_STAFF;

    const [applications, setApplications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [pagination, setPagination] = useState({ page: 1, limit: 20, totalItems: 0 });
    const [department, setDepartment] = useState(null);
    const [allDepartments, setAllDepartments] = useState([]);
    const [workflowAlert, setWorkflowAlert] = useState(null);
    const workflowAlertTimerRef = useRef(null);
    const [localSearch, setLocalSearch] = useState('');
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [dynamicOptions, setDynamicOptions] = useState({
        programs: [],
        universities: [],
        nationalities: [],
        countries: [],
        states: [],
        cities: []
    });
    const [counsellors, setCounsellors] = useState([]);
    const [selectedCounsellorId, setSelectedCounsellorId] = useState('');
    const [selectedApplicationIds, setSelectedApplicationIds] = useState([]);
    const [assigningCounsellor, setAssigningCounsellor] = useState(false);
    const { countries: countriesData } = useCountries();
    const nationalities = countriesData?.map(c => c.name) || [];

    const clearWorkflowAlertTimer = () => {
        if (workflowAlertTimerRef.current) {
            clearTimeout(workflowAlertTimerRef.current);
            workflowAlertTimerRef.current = null;
        }
    };

    const showWorkflowAlert = (payload) => {
        clearWorkflowAlertTimer();
        setWorkflowAlert(payload);
        workflowAlertTimerRef.current = setTimeout(() => {
            setWorkflowAlert(null);
            workflowAlertTimerRef.current = null;
        }, 8000);
    };

    const normalizeId = (value) => {
        if (!value) return null;
        return typeof value === 'object' ? (value._id || null) : value;
    };

    const formatStageLabel = (appObj) => {
        if (!appObj) return '';
        const stageName = appObj.stageRef?.name || (appObj.stage && appObj.stage.includes('→') ? appObj.stage.split('→')[0].trim() : appObj.stage);
        const subStageName = appObj.subStageRef?.name || (appObj.stage && appObj.stage.includes('→') ? appObj.stage.split('→')[1]?.trim() : null);
        return subStageName ? `${stageName} → ${subStageName}` : (stageName || '');
    };

    const getDepartmentNameById = useCallback((deptId) => {
        if (!deptId) return '';
        const found = allDepartments.find((d) => d._id?.toString() === deptId.toString());
        return found?.name || '';
    }, [allDepartments]);

    // Fetch departments for route heading + workflow alerts
    useEffect(() => {
        let isMounted = true;

        departmentService.getAllDepartments()
            .then((res) => {
                if (!isMounted || !res.success) return;

                const deptList = res.data || [];
                setAllDepartments(deptList);

                if (departmentId) {
                    const currentDept = deptList.find((d) => d._id === departmentId);
                    setDepartment(currentDept || null);
                } else {
                    setDepartment(null);
                }
            })
            .catch((err) => {
                console.error('Error fetching department:', err);
                if (isMounted) {
                    setAllDepartments([]);
                    setDepartment(null);
                }
            });

        return () => {
            isMounted = false;
        };
    }, [departmentId]);

    useEffect(() => () => clearWorkflowAlertTimer(), []);

    useEffect(() => {
        if (!canManageCounsellorAssignment) return;

        let isMounted = true;
        const fetchCounsellors = async () => {
            try {
                const res = await counsellorService.getCounsellors({
                    page: 1,
                    limit: 1000,
                    status: 'approved'
                });
                if (!isMounted) return;
                setCounsellors(res?.data || []);
            } catch (err) {
                console.error('Error fetching counsellors for assignment:', err);
                if (isMounted) setCounsellors([]);
            }
        };

        fetchCounsellors();
        return () => {
            isMounted = false;
        };
    }, [canManageCounsellorAssignment]);

    // Delete State
    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [appToDelete, setAppToDelete] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [restoreModalOpen, setRestoreModalOpen] = useState(false);
    const [appToRestore, setAppToRestore] = useState(null);
    const [isRestoring, setIsRestoring] = useState(false);
    const [unassignModalOpen, setUnassignModalOpen] = useState(false);
    const [unassignTarget, setUnassignTarget] = useState(null);
    const [isUnassigning, setIsUnassigning] = useState(false);

    // Modal & Action states
    const [actionLoading, setActionLoading] = useState(false);
    const [statusModal, setStatusModal] = useState({ open: false, appId: null, current: '' });
    const [stageModal, setStageModal] = useState({ open: false, appId: null, stageRef: null, subStageRef: null });
    const [mailModal, setMailModal] = useState({ open: false, appId: null, app: null, student: null });
    const [payModal, setPayModal] = useState({ open: false, appId: null });
    const [visaModal, setVisaModal] = useState({ open: false, appId: null });
    const [admissionModal, setAdmissionModal] = useState({ open: false, appId: null });

    // ── Status Update ──
    const handleStatusSave = async (newStatus) => {
        try {
            setActionLoading(true);
            await applicationService.updateStatus(statusModal.appId, newStatus);
            success('Payment status updated');
            setStatusModal({ open: false, appId: null, current: '' });
            fetchApplications(pagination.page);
        } catch (err) {
            showError(err.response?.data?.message || 'Failed to update status');
        } finally { setActionLoading(false); }
    };

    // ── Stage Update ──
    const handleStageSave = async (stageId, subStageId) => {
        try {
            setActionLoading(true);
            const previousApp = applications.find((a) => a._id === stageModal.appId) || null;
            const previousStageLabel = formatStageLabel(previousApp);
            const previousDepartmentId = normalizeId(previousApp?.departmentRef);

            const response = await applicationService.updateStage(stageModal.appId, stageId, subStageId);
            const updatedApp = response?.data || response;
            const updatedStageLabel = formatStageLabel(updatedApp);
            const updatedDepartmentId = normalizeId(updatedApp?.departmentRef);

            const previousDepartmentName = getDepartmentNameById(previousDepartmentId);
            const updatedDepartmentName = getDepartmentNameById(updatedDepartmentId);

            const stageChanged = previousStageLabel !== updatedStageLabel;
            const departmentChanged = previousDepartmentId !== updatedDepartmentId;

            showWorkflowAlert({
                stageText: stageChanged
                    ? `Stage moved: ${previousStageLabel || 'N/A'} -> ${updatedStageLabel || 'N/A'}`
                    : `Stage updated: ${updatedStageLabel || 'N/A'}`,
                departmentText: updatedDepartmentId
                    ? (departmentChanged
                        ? `Lead moved to department: ${updatedDepartmentName || 'Updated Department'}`
                        : `Current department: ${updatedDepartmentName || previousDepartmentName || 'N/A'}`)
                    : 'No department mapped for selected stage.',
            });

            success('Stage updated');
            setStageModal({ open: false, appId: null, stageRef: null, subStageRef: null });
            fetchApplications(pagination.page);
        } catch (err) {
            showError(err.response?.data?.message || 'Failed to update stage');
        } finally { setActionLoading(false); }
    };

    // ── Send Mail ──
    const handleSendMail = async (mailData) => {
        try {
            setActionLoading(true);
            await applicationService.sendMail(mailModal.appId, mailData);
            success('Email sent successfully');
            setMailModal({ open: false, appId: null, app: null, student: null });
            fetchApplications(pagination.page);
        } catch (err) {
            showError(err.response?.data?.message || 'Failed to send email');
        } finally { setActionLoading(false); }
    };

    // ── Payment ──
    const handlePayment = async (formData) => {
        try {
            setActionLoading(true);
            await applicationService.updatePayment(payModal.appId, formData);
            success('Payment recorded successfully');
            setPayModal({ open: false, appId: null });
            fetchApplications(pagination.page);
        } catch (err) {
            showError(err.response?.data?.message || 'Failed to record payment');
        } finally { setActionLoading(false); }
    };

    // ── Visa Letter ──
    const handleVisaLetter = async (formData) => {
        try {
            setActionLoading(true);
            await applicationService.uploadVisaLetter(visaModal.appId, formData);
            success('Visa letter uploaded successfully');
            setVisaModal({ open: false, appId: null });
            fetchApplications(pagination.page);
        } catch (err) {
            showError(err.response?.data?.message || 'Failed to upload visa letter');
        } finally { setActionLoading(false); }
    };

    // ── Admission Letter ──
    const handleAdmissionLetter = async (formData) => {
        try {
            setActionLoading(true);
            await applicationService.uploadAdmissionLetter(admissionModal.appId, formData);
            success('Admission letter uploaded successfully');
            setAdmissionModal({ open: false, appId: null });
            fetchApplications(pagination.page);
        } catch (err) {
            showError(err.response?.data?.message || 'Failed to upload admission letter');
        } finally { setActionLoading(false); }
    };

    const [filters, setFilters] = useState({
        stage: '',
        paymentStatus: '',
        search: '',
        startDate: '',
        endDate: '',
        program: '',
        nationality: '',
        country: '',
        state: '',
        city: '',
        university: ''
    });

    const [tempFilters, setTempFilters] = useState({ ...filters });

    const fetchFilterOptions = useCallback(async () => {
        try {
            const res = await applicationService.getFilterOptions();
            if (res.success) {
                setDynamicOptions(res.data);
            }
        } catch (err) {
            console.error('Error fetching filter options:', err);
        }
    }, []);

    useEffect(() => {
        fetchFilterOptions();
    }, [fetchFilterOptions]);

    // Removed auto-sync to filters.search to support manual apply



    const fetchApplications = useCallback(async (page = 1) => {
        try {
            setLoading(true);
            const params = {
                page,
                limit: pagination.limit,
                ...(departmentId && { departmentId }),
                ...(filters.stage && { stage: filters.stage }),
                ...(filters.paymentStatus && { paymentStatus: filters.paymentStatus }),
                ...(filters.search && { search: filters.search }),
                ...(filters.startDate && { startDate: filters.startDate }),
                ...(filters.endDate && { endDate: filters.endDate }),
                ...(filters.program && { program: filters.program }),
                ...(filters.nationality && { nationality: filters.nationality }),
                ...(filters.country && { country: filters.country }),
                ...(filters.state && { state: filters.state }),
                ...(filters.city && { city: filters.city }),
                ...(filters.university && { university: filters.university })
            };

            const response = isTrashView
                ? await applicationService.getTrashApplications(params)
                : await applicationService.getApplications(params);

            const nextApplications = response.data || [];
            setApplications(nextApplications);
            setSelectedApplicationIds((prev) => prev.filter((id) => nextApplications.some((app) => app._id === id)));
            if (response.pagination) {
                setPagination(prev => ({
                    ...prev,
                    ...response.pagination,
                    totalItems: response.pagination.total || 0,
                    page
                }));
            }
        } catch (err) {
            console.error('Error fetching applications:', err);
            showError(err.response?.data?.message || 'Failed to fetch applications');
        } finally {
            setLoading(false);
        }
    }, [filters, pagination.limit, departmentId, showError, isTrashView]);

    useEffect(() => {
        fetchApplications(1);
    }, [filters, departmentId, fetchApplications]);

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= Math.ceil(pagination.totalItems / pagination.limit)) {
            fetchApplications(newPage);
        }
    };

    const handleDeleteClick = (app) => {
        setAppToDelete(app);
        setDeleteModalOpen(true);
    };

    const confirmDelete = async () => {
        if (!appToDelete) return;

        setIsDeleting(true);
        try {
            if (isTrashView) {
                await applicationService.permanentlyDeleteApplication(appToDelete._id);
                success('Application permanently deleted successfully');
            } else {
                await applicationService.deleteApplication(appToDelete._id);
                success('Application deleted successfully');
            }
            setDeleteModalOpen(false);
            setAppToDelete(null);
            // Refresh current page
            fetchApplications(pagination.page);
        } catch (err) {
            console.error('Error deleting application:', err);
            showError(err.response?.data?.message || 'Failed to delete application');
        } finally {
            setIsDeleting(false);
        }
    };

    const handleRestoreClick = (app) => {
        setAppToRestore(app);
        setRestoreModalOpen(true);
    };

    const confirmRestore = async () => {
        if (!appToRestore?._id) return;
        try {
            setIsRestoring(true);
            await applicationService.restoreApplication(appToRestore._id);
            success('Application restored successfully');
            setRestoreModalOpen(false);
            setAppToRestore(null);
            fetchApplications(pagination.page);
        } catch (err) {
            showError(err.response?.data?.message || 'Failed to restore application');
        } finally {
            setIsRestoring(false);
        }
    };

    const handleUnassignClick = (application, counsellor) => {
        setUnassignTarget({
            applicationId: application?._id,
            applicationNo: application?.applicationNo,
            counsellorId: counsellor?.id,
            counsellorName: counsellor?.name
        });
        setUnassignModalOpen(true);
    };

    const confirmUnassignCounsellor = async () => {
        if (!unassignTarget?.applicationId || !unassignTarget?.counsellorId) return;

        try {
            setIsUnassigning(true);
            await applicationService.unassignCounsellorFromApplication(
                unassignTarget.applicationId,
                unassignTarget.counsellorId
            );
            success(`Lead unassigned: ${unassignTarget.counsellorName}`);
            setUnassignModalOpen(false);
            setUnassignTarget(null);
            fetchApplications(pagination.page);
        } catch (err) {
            showError(err.response?.data?.message || 'Failed to unassign lead');
        } finally {
            setIsUnassigning(false);
        }
    };

    // Since we're doing server-side filtering now, filteredApplications is just applications
    const filteredApplications = applications;

    const selectedVisibleCount = filteredApplications.filter((app) => selectedApplicationIds.includes(app._id)).length;
    const allVisibleSelected = filteredApplications.length > 0 && selectedVisibleCount === filteredApplications.length;

    const handleToggleApplicationSelection = (applicationId) => {
        setSelectedApplicationIds((prev) => (
            prev.includes(applicationId)
                ? prev.filter((id) => id !== applicationId)
                : [...prev, applicationId]
        ));
    };

    const handleToggleSelectAllVisible = () => {
        const visibleIds = filteredApplications.map((app) => app._id);
        if (!visibleIds.length) return;

        setSelectedApplicationIds((prev) => {
            if (allVisibleSelected) {
                return prev.filter((id) => !visibleIds.includes(id));
            }
            return Array.from(new Set([...prev, ...visibleIds]));
        });
    };

    const handleAssignCounsellor = async () => {
        if (!selectedCounsellorId) {
            showError('Please select a counsellor');
            return;
        }

        if (!selectedApplicationIds.length) {
            showError('Please select at least one application');
            return;
        }

        try {
            setAssigningCounsellor(true);
            const res = await applicationService.assignCounsellorBulk(selectedApplicationIds, selectedCounsellorId);
            const assignedCount = res?.data?.assignedCount || 0;
            const skippedCount = res?.data?.skipped?.length || 0;
            success(`Assigned ${assignedCount} application(s)${skippedCount ? `, skipped ${skippedCount}` : ''}`);
            setSelectedApplicationIds([]);
            fetchApplications(pagination.page);
        } catch (err) {
            showError(err.response?.data?.message || 'Failed to assign applications');
        } finally {
            setAssigningCounsellor(false);
        }
    };

    const handleApplyFilters = () => {
        const nextFilters = {
            ...tempFilters,
            search: (localSearch || '').trim()
        };
        setTempFilters(nextFilters);
        setFilters(nextFilters);
    };

    const handleResetFilters = () => {
        const resetObj = {
            stage: '',
            paymentStatus: '',
            search: '',
            startDate: '',
            endDate: '',
            program: '',
            nationality: '',
            country: '',
            state: '',
            city: '',
            university: ''
        };
        setLocalSearch('');
        setTempFilters(resetObj);
        setFilters(resetObj);
    };

    const StatusBadge = ({ status, onClick }) => {
        const styles = {
            unpaid: 'sal-badge-amber', paid: 'sal-badge-emerald', cancelled: 'sal-badge-red'
        };
        const canEdit = user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN || user?.role === ROLES.COUNSELLOR;
        return (
            <button
                className={tw(`sal-badge ${canEdit ? 'sal-badge-clickable' : ''} ${styles[status] || 'sal-badge-gray'}`)}
                onClick={canEdit ? onClick : undefined}
                disabled={!canEdit}
            >
                {status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Unknown'}
            </button>
        );
    };

    const StageBadge = ({ stage, stageRef, subStageRef, onClick, disabled }) => {
        const canEdit = user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN || user?.role === ROLES.COUNSELLOR;
        const isDisabled = !canEdit || disabled;

        // Prefer populated refs for display; fall back to combined string stage
        const stageName = stageRef?.name || (stage && stage.includes('→') ? stage.split('→')[0].trim() : stage);
        const subStageName = subStageRef?.name || (stage && stage.includes('→') ? stage.split('→')[1]?.trim() : null);

        return (
            <button
                className={`group inline-flex w-full min-w-44 max-w-56 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all ${
                    isDisabled
                        ? 'cursor-not-allowed border-gray-200 bg-gray-50 text-gray-400'
                        : 'cursor-pointer border-indigo-200 bg-indigo-50 text-indigo-700 hover:border-indigo-300 hover:bg-indigo-100'
                }`}
                onClick={!isDisabled ? onClick : undefined}
                disabled={isDisabled}
            >
                <div className="min-w-0">
                    <div className={`truncate text-xs font-bold ${isDisabled ? 'text-gray-500' : 'text-indigo-700'}`} title={stageName || 'N/A'}>
                        {stageName || 'N/A'}
                    </div>
                    <div className={`mt-0.5 truncate text-[11px] ${isDisabled ? 'text-gray-400' : 'text-indigo-600/80'}`} title={subStageName || 'No sub-stage'}>
                        {subStageName || 'No sub-stage'}
                    </div>
                </div>
                {!isDisabled && <ChevronRight size={14} className="shrink-0 text-indigo-500 transition-transform group-hover:translate-x-0.5" />}
            </button>
        );
    };

    const SentBadge = ({ isSent }) => (
        <span className={tw(`sal-badge ${isSent ? 'sal-badge-emerald' : 'sal-badge-gray'}`)}>
            {isSent ? '✓ Sent' : 'Not Sent'}
        </span>
    );

    const getAssignedCounsellors = (app) => {
        const fromArray = Array.isArray(app?.assignedCounsellorIds)
            ? app.assignedCounsellorIds.filter((c) => c && typeof c === 'object')
            : [];

        if (fromArray.length > 0) {
            return fromArray.map((c) => ({
                id: c._id,
                name: c.fullName || `${c.firstName || ''} ${c.lastName || ''}`.trim() || 'N/A',
                uniqueId: c.uniqueId || ''
            }));
        }

        if (app?.recruitmentCounsellorId && typeof app.recruitmentCounsellorId === 'object') {
            return [{
                id: app.recruitmentCounsellorId._id,
                name: app.recruitmentCounsellorId.fullName || `${app.recruitmentCounsellorId.firstName || ''} ${app.recruitmentCounsellorId.lastName || ''}`.trim() || 'N/A',
                uniqueId: app.recruitmentCounsellorId.uniqueId || ''
            }];
        }

        return [];
    };

    const totalPages = Math.ceil(pagination.totalItems / pagination.limit) || 1;

    return (
        <div className="p-6">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Applications' }
                ]}
            />

            <div className="mb-6">
                <h1 className="text-2xl font-bold text-gray-900">
                    {isTrashView
                        ? 'Applications Trash'
                        : (department ? `${department.name} Applications` : "All Applications")}
                </h1>
                <p className="text-gray-600 mt-1">
                    {isTrashView
                        ? 'Only Super Admin can restore or permanently delete trashed applications.'
                        : (department ? `Manage applications currently in the ${department.name} department` : "Manage all student applications")}
                </p>
            </div>

            {workflowAlert && (
                <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                    <div className="flex items-start gap-2">
                        <CheckCircle2 size={18} className="text-emerald-700 mt-0.5 shrink-0" />
                        <div>
                            <p className="text-sm font-bold text-emerald-800">Workflow Updated</p>
                            <p className="text-sm text-emerald-800 mt-0.5">{workflowAlert.stageText}</p>
                            <p className="text-sm text-emerald-800 mt-0.5">{workflowAlert.departmentText}</p>
                        </div>
                    </div>
                </div>
            )}

            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 mb-6 flex flex-col gap-6">
                {/* Row 1: Primary Search & Basic Filters */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                    <div className="lg:col-span-4 space-y-1.5">
                        <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest ml-1">Search Student</label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                            <input
                                type="text"
                                placeholder="Name, Email, Unique ID..."
                                className="w-full pl-9 pr-4 py-2.5 bg-gray-50/50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-transparent text-sm transition-all outline-none"
                                value={localSearch}
                                onChange={(e) => {
                                    const nextValue = e.target.value;
                                    setLocalSearch(nextValue);
                                    setTempFilters(prev => ({ ...prev, search: nextValue }));
                                }}
                            />
                            {localSearch && (
                                <button
                                    onClick={() => setLocalSearch('')}
                                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="lg:col-span-2 space-y-1.5">
                        <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest ml-1">Start Date</label>
                        <input
                            type="date"
                            value={tempFilters.startDate}
                            onChange={(e) => setTempFilters({ ...tempFilters, startDate: e.target.value })}
                            className="w-full px-3 py-2.5 bg-gray-50/50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary-500 text-sm font-medium text-gray-700 outline-none transition-all"
                        />
                    </div>

                    <div className="lg:col-span-2 space-y-1.5">
                        <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest ml-1">End Date</label>
                        <input
                            type="date"
                            value={tempFilters.endDate}
                            onChange={(e) => setTempFilters({ ...tempFilters, endDate: e.target.value })}
                            className="w-full px-3 py-2.5 bg-gray-50/50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary-500 text-sm font-medium text-gray-700 outline-none transition-all"
                        />
                    </div>

                    <div className="lg:col-span-2 space-y-1.5">
                        <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest ml-1">Payment</label>
                        <select
                            value={tempFilters.paymentStatus}
                            onChange={e => setTempFilters({ ...tempFilters, paymentStatus: e.target.value })}
                            className="w-full px-3 py-2.5 bg-gray-50/50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary-500 text-sm font-medium text-gray-700 outline-none"
                        >
                            <option value="">All Status</option>
                            {PAYMENT_STATUSES.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
                        </select>
                    </div>

                    <div className="lg:col-span-2 flex gap-2">
                        <button
                            onClick={() => setShowAdvanced(!showAdvanced)}
                            className={`flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border transition-all text-sm font-bold ${showAdvanced ? 'bg-primary-50 border-primary-200 text-primary-700 shadow-sm' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                        >
                            <Filter size={16} />
                            {showAdvanced ? 'Simple' : 'Advanced'}
                        </button>
                    </div>
                </div>

                {/* Row 2: Advanced Filters */}
                {showAdvanced && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 p-5 bg-gray-50/30 rounded-2xl border border-gray-100 animate-in fade-in slide-in-from-top-4 duration-300">
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider ml-1">Program</label>
                            <SearchableSelect
                                options={dynamicOptions.programs.map(p => ({ label: p, value: p }))}
                                value={tempFilters.program}
                                onChange={(val) => setTempFilters({ ...tempFilters, program: val })}
                                placeholder="All Programs"
                                searchPlaceholder="Search programs..."
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider ml-1">Nationality</label>
                            <SearchableSelect
                                options={dynamicOptions.nationalities.map(n => ({ label: n, value: n }))}
                                value={tempFilters.nationality}
                                onChange={(val) => setTempFilters({ ...tempFilters, nationality: val })}
                                placeholder="All Nationalities"
                                searchPlaceholder="Search nationality..."
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider ml-1">University</label>
                            <SearchableSelect
                                options={dynamicOptions.universities.map(u => ({ label: u, value: u }))}
                                value={tempFilters.university}
                                onChange={(val) => setTempFilters({ ...tempFilters, university: val })}
                                placeholder="All Universities"
                                searchPlaceholder="Search universities..."
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider ml-1">Location (Country/State)</label>
                            <div className="flex gap-2">
                                <div className="w-1/2">
                                    <SearchableSelect
                                        options={dynamicOptions.countries.map(c => ({ label: c, value: c }))}
                                        value={tempFilters.country}
                                        onChange={(val) => setTempFilters({ ...tempFilters, country: val })}
                                        placeholder="Country"
                                        searchPlaceholder="Search..."
                                    />
                                </div>
                                <div className="w-1/2">
                                    <SearchableSelect
                                        options={dynamicOptions.states.map(s => ({ label: s, value: s }))}
                                        value={tempFilters.state}
                                        onChange={(val) => setTempFilters({ ...tempFilters, state: val })}
                                        placeholder="State"
                                        searchPlaceholder="Search..."
                                    />
                                </div>
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider ml-1">City</label>
                            <SearchableSelect
                                options={dynamicOptions.cities.map(c => ({ label: c, value: c }))}
                                value={tempFilters.city}
                                onChange={(val) => setTempFilters({ ...tempFilters, city: val })}
                                placeholder="All Cities"
                                searchPlaceholder="Search city..."
                            />
                        </div>
                    </div>
                )}

                {/* Bottom Row: Action Buttons */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 border-t border-gray-50">
                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => fetchApplications(pagination.page)}
                            disabled={loading}
                            className="flex items-center gap-2 text-gray-500 hover:text-primary-600 transition-colors text-sm font-medium pr-4 border-r border-gray-200"
                        >
                            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                            Refresh Results
                        </button>

                        {(localSearch || filters.startDate || filters.endDate || filters.paymentStatus || filters.program || filters.nationality || filters.country || filters.university) && (
                            <div className="flex flex-wrap gap-2">
                                <span className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mr-1">Active:</span>
                                {filters.search && <span className="px-2 py-0.5 bg-primary-50 text-primary-700 rounded-md text-[10px] font-bold border border-primary-100 flex items-center gap-1.5">Search <button onClick={() => { setLocalSearch(''); setFilters({ ...filters, search: '' }); setTempFilters({ ...tempFilters, search: '' }); }}><X size={10} /></button></span>}
                                {filters.paymentStatus && <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-md text-[10px] font-bold border border-emerald-100 flex items-center gap-1.5">Status <button onClick={() => { setFilters({ ...filters, paymentStatus: '' }); setTempFilters({ ...tempFilters, paymentStatus: '' }); }}><X size={10} /></button></span>}
                                {filters.program && <span className="px-2 py-0.5 bg-amber-50 text-amber-700 rounded-md text-[10px] font-bold border border-amber-100 flex items-center gap-1.5">Program <button onClick={() => { setFilters({ ...filters, program: '' }); setTempFilters({ ...tempFilters, program: '' }); }}><X size={10} /></button></span>}
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                        <button
                            onClick={handleResetFilters}
                            className="w-full sm:w-auto px-6 py-2.5 text-gray-500 hover:bg-gray-100 rounded-xl text-sm font-bold transition-all border border-gray-200 sm:border-transparent shadow-sm hover:shadow-md"
                        >
                            Reset
                        </button>
                        <button
                            onClick={handleApplyFilters}
                            disabled={loading}
                            className="w-full sm:px-8 py-2.5 bg-primary-600 text-white rounded-xl text-sm font-bold hover:bg-primary-700 transition-all shadow-lg hover:shadow-primary-200 flex items-center justify-center gap-2 group"
                        >
                            {loading ? <Loader2 size={18} className="animate-spin" /> : <Search size={18} className="group-hover:scale-110 transition-transform" />}
                            Apply Filters
                        </button>
                    </div>
                </div>

            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                {loading && applications.length === 0 ? (
                    <div className="p-12 text-center text-gray-500 flex flex-col items-center">
                        <RefreshCw size={32} className="animate-spin text-primary-500 mb-4" />
                        <p>Loading applications...</p>
                    </div>
                ) : filteredApplications.length > 0 ? (
                    <>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-gray-50 border-b border-gray-100 text-gray-600 text-xs uppercase tracking-wider">
                                        {canManageCounsellorAssignment && (
                                            <th className="py-3 px-4 font-semibold w-[44px]">
                                                <input
                                                    type="checkbox"
                                                    checked={allVisibleSelected}
                                                    onChange={handleToggleSelectAllVisible}
                                                    className="w-4 h-4 cursor-pointer"
                                                    aria-label="Select all visible applications"
                                                />
                                            </th>
                                        )}
                                        {showAssignedCounsellorColumn && <th className="py-3 px-4 font-semibold">Assigned Lead</th>}
                                        <th className="py-3 px-4 font-semibold min-w-[130px]">App #</th>
                                        <th className="py-3 px-4 font-semibold">Student</th>
                                        <th className="py-3 px-4 font-semibold">Program</th>
                                        <th className="py-3 px-4 font-semibold">Status</th>
                                        <th className="py-3 px-4 font-semibold min-w-52">Stage</th>
                                        <th className="py-3 px-4 font-semibold">Payment Date</th>
                                        <th className="py-3 px-4 font-semibold text-center">Invoice</th>
                                        <th className="py-3 px-4 font-semibold text-center" style={{ color: '#7c3aed' }}>Visa Letter</th>
                                        <th className="py-3 px-4 font-semibold text-center" style={{ color: '#0369a1' }}>Admission Letter</th>
                                        {showMailColumns && <th className="py-3 px-4 font-semibold text-center">Send Mail</th>}
                                        {showMailColumns && <th className="py-3 px-4 font-semibold text-center">Sent</th>}
                                        <th className="py-3 px-4 font-semibold text-center">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 text-sm">
                                    {filteredApplications.map((app, index) => (
                                        <tr key={app._id} className="hover:bg-gray-50/50 transition-colors">
                                            {canManageCounsellorAssignment && (
                                                <td className="py-3 px-4">
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedApplicationIds.includes(app._id)}
                                                        onChange={() => handleToggleApplicationSelection(app._id)}
                                                        className="w-4 h-4 cursor-pointer"
                                                        aria-label={`Select application ${app.applicationNo || app._id}`}
                                                    />
                                                </td>
                                            )}
                                            {showAssignedCounsellorColumn && (
                                                <td className="py-3 px-4 min-w-[210px]">
                                                    {(() => {
                                                        const assignedCounsellors = getAssignedCounsellors(app);
                                                        if (!assignedCounsellors.length) {
                                                            return (
                                                                <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-1 rounded-md">
                                                                    Unassigned
                                                                </span>
                                                            );
                                                        }

                                                        return (
                                                            <div className="flex flex-col gap-1">
                                                                {assignedCounsellors.map((c) => (
                                                                    <div key={c.id || c.name} className="text-xs flex items-center gap-1.5">
                                                                        <span className="font-semibold text-gray-900">{c.name}</span>
                                                                        {c.uniqueId ? <span className="text-primary-600 ml-1">({c.uniqueId})</span> : null}
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleUnassignClick(app, c)}
                                                                            className="ml-1 inline-flex items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 w-5 h-5"
                                                                            title="Unassign lead"
                                                                        >
                                                                            <X size={11} />
                                                                        </button>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        );
                                                    })()}
                                                </td>
                                            )}
                                            <td className="py-3 px-4 min-w-[130px]">
                                                <div className="font-semibold text-gray-500 mb-1 text-xs">
                                                    #{(pagination.page - 1) * pagination.limit + index + 1}
                                                </div>
                                                <div className="font-medium text-primary-600">
                                                    {app.applicationNo || 'N/A'}
                                                </div>
                                            </td>
                                            <td className="py-3 px-4">
                                                {app.studentId?.uniqueId && (
                                                    <div className="text-xs font-bold text-primary-600 uppercase tracking-tight mb-0.5">
                                                        <Link to={`/students/${app.studentId?._id}`} className="hover:underline">
                                                            {app.studentId?.uniqueId}
                                                        </Link>
                                                    </div>
                                                )}
                                                <div className="font-medium text-gray-900 leading-tight">
                                                    {app.studentId?.firstName} {app.studentId?.lastName}
                                                </div>
                                                <div className="flex flex-col gap-0.5 mt-1">
                                                    <div className="text-sm text-gray-600 flex items-center gap-1">
                                                        <Mail size={12} className="text-gray-400" />
                                                        <a href={`mailto:${app.studentId?.email}`} className="hover:text-primary-600 truncate max-w-[180px]">
                                                            {app.studentId?.email}
                                                        </a>
                                                    </div>
                                                    {app.studentId?.phone && (
                                                        <div className="text-xs text-gray-900 flex items-center gap-1 font-medium">
                                                            <Phone size={12} className="text-gray-400" />
                                                            <a href={`tel:${app.studentId?.phone}`} className="hover:text-primary-600">
                                                                {app.studentId?.phone}
                                                            </a>
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-3 px-4 max-w-[250px]">
                                                <div className="font-medium text-gray-900 truncate" title={app.programSnapshot?.programName}>
                                                    {app.programSnapshot?.programName || 'N/A'}
                                                </div>
                                                <div className="text-xs text-gray-500 truncate" title={app.programSnapshot?.universityName}>
                                                    {app.programSnapshot?.universityName || ''}
                                                </div>
                                            </td>
                                            <td className="py-3 px-4">
                                                <StatusBadge
                                                    status={app.paymentStatus}
                                                    onClick={!isTrashView ? () => setStatusModal({ open: true, appId: app._id, current: app.paymentStatus }) : undefined}
                                                />
                                            </td>
                                            <td className="py-3 px-4 min-w-52">
                                                <StageBadge
                                                    stage={app.stage}
                                                    stageRef={app.stageRef}
                                                    subStageRef={app.subStageRef}
                                                    onClick={!isTrashView && app.paymentStatus !== 'cancelled' ? () => setStageModal({ open: true, appId: app._id, stageRef: app.stageRef?._id || app.stageRef || null, subStageRef: app.subStageRef?._id || app.subStageRef || null }) : undefined}
                                                    disabled={isTrashView || app.paymentStatus === 'cancelled'}
                                                />
                                            </td>
                                            <td className="py-3 px-4 text-gray-500 text-xs">
                                                {app.paymentDate ? new Date(app.paymentDate).toLocaleDateString('en-IN', {
                                                    day: '2-digit', month: 'short', year: 'numeric'
                                                }) : '—'}
                                            </td>
                                            <td className="py-3 px-4 text-center">
                                                <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center', justifyContent: 'center' }}>
                                                    {app.paymentStatus === 'paid' && (
                                                        <span className={tw("sal-badge sal-badge-emerald")} style={{ fontSize: '0.72rem', cursor: 'default' }} title="Paid">✓</span>
                                                    )}
                                                    <button className={tw("sal-mail-btn")} style={{
                                                        background: (app.paymentStatus === 'cancelled' || isTrashView) ? '#f3f4f6' : 'var(--color-primary-50)',
                                                        color: (app.paymentStatus === 'cancelled' || isTrashView) ? '#9ca3af' : 'var(--color-primary-600)',
                                                        borderColor: (app.paymentStatus === 'cancelled' || isTrashView) ? '#e5e7eb' : 'var(--color-primary-200)',
                                                        cursor: (app.paymentStatus === 'cancelled' || isTrashView) ? 'not-allowed' : 'pointer'
                                                    }}
                                                        onClick={() => setPayModal({ open: true, appId: app._id })}
                                                        disabled={isTrashView || app.paymentStatus === 'cancelled'}
                                                    >
                                                        {app.paymentProof?.length > 0 ? <CheckCircle2 size={15} /> : <Upload size={15} />}
                                                        {app.paymentProof?.length > 0 ? 'Uploaded' : 'Upload'}
                                                    </button>
                                                </div>
                                            </td>
                                            {/* Visa Letter */}
                                            <td className="py-3 px-4 text-center">
                                                {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN || user?.role === ROLES.COUNSELLOR) && !isTrashView ? (
                                                    <button className={tw("sal-mail-btn")} style={{
                                                        background: '#faf5ff', color: '#7c3aed',
                                                        borderColor: '#c4b5fd', cursor: 'pointer'
                                                    }}
                                                        onClick={() => setVisaModal({ open: true, appId: app._id })}
                                                    >
                                                        {app.visaLetter?.length > 0 ? <CheckCircle2 size={15} /> : <Upload size={15} />}
                                                        {app.visaLetter?.length > 0 ? 'Uploaded' : 'Upload'}
                                                    </button>
                                                ) : (
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'center' }}>
                                                        {app.visaLetter?.length > 0 ? (
                                                            <>
                                                                <span className="text-emerald-600 font-bold text-xs uppercase">Issued</span>
                                                                <a 
                                                                    href={`${import.meta.env.VITE_API_URL?.replace('/api', '')}/${app.visaLetter[0].path}`}
                                                                    target="_blank" 
                                                                    rel="noopener noreferrer"
                                                                    className="text-[10px] text-primary-600 hover:underline flex items-center gap-1"
                                                                >
                                                                    <Download size={10} /> Download
                                                                </a>
                                                            </>
                                                        ) : (
                                                            <span className="text-gray-400 font-medium text-xs">Not Issued</span>
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                            {/* Admission Letter */}
                                            <td className="py-3 px-4 text-center">
                                                {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN || user?.role === ROLES.COUNSELLOR) ? (
                                                    <button className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 text-sky-700 border border-sky-200 rounded-lg text-xs font-medium hover:bg-sky-100 transition-colors"
                                                        onClick={() => setAdmissionModal({ open: true, appId: app._id, app })}
                                                    >
                                                        {app.admissionLetter?.length > 0 ? <CheckCircle2 size={14} /> : <Upload size={14} />}
                                                        {app.admissionLetter?.length > 0 ? 'Uploaded' : 'Upload'}
                                                    </button>
                                                ) : (
                                                    <div className="flex flex-col items-center gap-1">
                                                        {app.admissionLetter?.length > 0 ? (
                                                            <>
                                                                <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-tight">Issued</span>
                                                                <a 
                                                                    href={`${import.meta.env.VITE_API_URL?.replace('/api', '')}/${app.admissionLetter[0].path}`}
                                                                    target="_blank" 
                                                                    rel="noopener noreferrer"
                                                                    className="inline-flex items-center gap-1 text-[10px] text-blue-600 hover:underline"
                                                                >
                                                                    <Download size={10} /> Download
                                                                </a>
                                                            </>
                                                        ) : (
                                                            <span className="text-[11px] text-gray-400 font-medium">Not Issued</span>
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                            {showMailColumns && (
                                                <>
                                                    <td className="py-3 px-4 text-center">
                                                        <button className={tw("sal-mail-btn")}
                                                            style={{
                                                                cursor: app.paymentStatus === 'cancelled' ? 'not-allowed' : 'pointer',
                                                                opacity: app.paymentStatus === 'cancelled' ? 0.6 : 1
                                                            }}
                                                            onClick={() => setMailModal({ open: true, appId: app._id, app, student: app.studentId })}
                                                            disabled={app.paymentStatus === 'cancelled'}
                                                        >
                                                            <Mail size={15} /> Send
                                                        </button>
                                                    </td>
                                                    <td className="py-3 px-4 text-center">
                                                        <SentBadge isSent={app.isSent} />
                                                    </td>
                                                </>
                                            )}
                                            <td className="py-3 px-4 text-center">
                                                <div className="flex items-center justify-center gap-2">
                                                    <button
                                                        onClick={() => navigate(`/applications/${app._id}`)}
                                                        className="inline-flex flex-col items-center justify-center p-1.5 text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                                                        title="View Application"
                                                    >
                                                        <Eye size={18} />
                                                    </button>
                                                    {isTrashView && user?.role === ROLES.SUPER_ADMIN && (
                                                        <button
                                                            onClick={() => handleRestoreClick(app)}
                                                            disabled={isRestoring}
                                                            className="inline-flex flex-col items-center justify-center p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                                            title="Restore Application"
                                                        >
                                                            <RotateCcw size={18} />
                                                        </button>
                                                    )}
                                                    {!isTrashView && (user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN || user?.role === ROLES.COUNSELLOR) && app.paymentStatus !== 'paid' && (
                                                        <button
                                                            onClick={() => handleDeleteClick(app)}
                                                            className="inline-flex flex-col items-center justify-center p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                                            title="Delete Application"
                                                        >
                                                            <Trash2 size={18} />
                                                        </button>
                                                    )}
                                                    {isTrashView && user?.role === ROLES.SUPER_ADMIN && (
                                                        <button
                                                            onClick={() => handleDeleteClick(app)}
                                                            className="inline-flex flex-col items-center justify-center p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                                            title="Permanently Delete Application"
                                                        >
                                                            <Trash2 size={18} />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {canManageCounsellorAssignment && selectedApplicationIds.length > 0 && (
                            <div className="px-6 py-4 border-t border-gray-100 bg-emerald-50/70 flex flex-col lg:flex-row gap-3 lg:items-end justify-between">
                                <div className="text-sm text-emerald-900">
                                    Selected Applications: <span className="font-semibold">{selectedApplicationIds.length}</span>
                                </div>

                                <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
                                    <div className="min-w-[250px]">
                                        <label className="text-[11px] font-bold text-emerald-700 uppercase tracking-widest ml-1">Assign To Counsellor</label>
                                        <select
                                            value={selectedCounsellorId}
                                            onChange={(e) => setSelectedCounsellorId(e.target.value)}
                                            className="mt-1 w-full px-3 py-2.5 bg-white border border-emerald-200 rounded-xl focus:ring-2 focus:ring-primary-500 text-sm font-medium text-gray-700 outline-none"
                                        >
                                            <option value="">Select Counsellor</option>
                                            {counsellors.map((c) => {
                                                const name = c.fullName || `${c.firstName || ''} ${c.lastName || ''}`.trim() || c.email;
                                                return (
                                                    <option key={c._id} value={c._id}>
                                                        {name}{c.uniqueId ? ` (${c.uniqueId})` : ''}
                                                    </option>
                                                );
                                            })}
                                        </select>
                                    </div>
                                    <button
                                        onClick={handleAssignCounsellor}
                                        disabled={assigningCounsellor || !selectedCounsellorId}
                                        className="sm:self-end px-5 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                                    >
                                        {assigningCounsellor ? 'Assigning...' : 'Assign Selected'}
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Pagination Controls */}
                        {pagination.totalItems > 0 && (
                            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-between">
                                <div className="text-sm text-gray-600">
                                    Showing <span className="font-semibold text-gray-900">{((pagination.page - 1) * pagination.limit) + 1}</span> to <span className="font-semibold text-gray-900">{Math.min(pagination.page * pagination.limit, pagination.totalItems)}</span> of <span className="font-semibold text-gray-900">{pagination.totalItems}</span> applications
                                </div>

                                <div className="flex space-x-2">
                                    <button
                                        onClick={() => handlePageChange(pagination.page - 1)}
                                        disabled={pagination.page <= 1 || loading}
                                        className={`p-1.5 rounded-lg border ${pagination.page <= 1 ? 'border-gray-200 text-gray-400 bg-gray-50 cursor-not-allowed' : 'border-gray-300 text-gray-600 hover:bg-white bg-white shadow-sm'}`}
                                    >
                                        <ChevronLeft size={18} />
                                    </button>

                                    <div className="flex items-center space-x-1 px-2">
                                        {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                            // Logic to show pages around current page
                                            let pageNum;
                                            if (totalPages <= 5) pageNum = i + 1;
                                            else if (pagination.page <= 3) pageNum = i + 1;
                                            else if (pagination.page >= totalPages - 2) pageNum = totalPages - 4 + i;
                                            else pageNum = pagination.page - 2 + i;

                                            return (
                                                <button
                                                    key={pageNum}
                                                    onClick={() => handlePageChange(pageNum)}
                                                    disabled={loading}
                                                    className={`w-8 h-8 rounded-lg text-sm font-medium ${pagination.page === pageNum ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-200'}`}
                                                >
                                                    {pageNum}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    <button
                                        onClick={() => handlePageChange(pagination.page + 1)}
                                        disabled={pagination.page >= totalPages || loading}
                                        className={`p-1.5 rounded-lg border ${pagination.page >= totalPages ? 'border-gray-200 text-gray-400 bg-gray-50 cursor-not-allowed' : 'border-gray-300 text-gray-600 hover:bg-white bg-white shadow-sm'}`}
                                    >
                                        <ChevronRight size={18} />
                                    </button>
                                </div>
                            </div>
                        )}
                    </>
                ) : (
                    <div className="p-16 text-center bg-white">
                        <div className="text-gray-300 text-6xl mb-6 flex justify-center">
                            <FileText size={64} />
                        </div>
                        <h3 className="text-2xl font-bold text-gray-800 mb-2">No Applications Found</h3>
                        <p className="text-gray-500 font-medium">
                            {isTrashView
                                ? 'Trash is empty.'
                                : (localSearch || filters.search || filters.stage || filters.paymentStatus
                                ? 'No applications match your current filters.'
                                : 'There are no applications submitted yet.')}
                        </p>
                        {(localSearch || filters.stage || filters.paymentStatus || filters.startDate || filters.endDate || filters.program || filters.university || filters.nationality) && (
                            <button
                                onClick={() => {
                                    setLocalSearch('');
                                    setFilters({
                                        stage: '', paymentStatus: '', search: '', startDate: '', endDate: '',
                                        program: '', nationality: '', country: '', state: '', city: '',
                                        university: ''
                                    });
                                }}
                                className="mt-4 px-4 py-2 bg-primary-50 text-primary-600 font-medium rounded-lg hover:bg-primary-100 transition-colors"
                            >
                                Clear All Filters
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* ── Modals ── */}
            <StatusModal isOpen={statusModal.open}
                onClose={() => setStatusModal({ open: false, appId: null, current: '' })}
                currentStatus={statusModal.current}
                onSave={handleStatusSave} loading={actionLoading} />

            <StageModal isOpen={stageModal.open}
                onClose={() => setStageModal({ open: false, appId: null, stageRef: null, subStageRef: null })}
                currentStageRef={stageModal.stageRef}
                currentSubStageRef={stageModal.subStageRef}
                onSave={handleStageSave} loading={actionLoading} />

            <PaymentModal isOpen={payModal.open}
                onClose={() => setPayModal({ open: false, appId: null })}
                onSave={handlePayment} loading={actionLoading} />

            <VisaLetterModal isOpen={visaModal.open}
                onClose={() => setVisaModal({ open: false, appId: null })}
                onSave={handleVisaLetter} loading={actionLoading} />

            <OfferLetterModal isOpen={offerModal.open}
                onClose={() => setOfferModal({ open: false, appId: null })}
                onSave={handleOfferLetter} loading={actionLoading} />

            <SendMailModal isOpen={mailModal.open}
                onClose={() => setMailModal({ open: false, appId: null, app: null, student: null })}
                application={mailModal.app} student={mailModal.student}
                onSend={handleSendMail} loading={actionLoading} />

            {/* Delete Confirmation Dialog */}
            <AlertDialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{isTrashView ? 'Permanently Delete Application' : 'Delete Application'}</AlertDialogTitle>
                        <AlertDialogDescription>
                            {isTrashView ? (
                                <>
                                    Are you sure you want to permanently delete the application <strong>{appToDelete?.applicationNo}</strong> from trash? This action cannot be undone.
                                </>
                            ) : (
                                <>
                                    Are you sure you want to delete the application <strong>{appToDelete?.applicationNo}</strong>? This action cannot be undone.
                                    <br /><br />
                                    <span className="text-red-500 font-medium text-xs">Note: Paid applications cannot be deleted.</span>
                                </>
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={confirmDelete}
                            disabled={isDeleting}
                            className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
                        >
                            {isDeleting ? 'Deleting...' : (isTrashView ? 'Delete Permanently' : 'Delete Application')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={restoreModalOpen} onOpenChange={setRestoreModalOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Restore Application</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to restore the application <strong>{appToRestore?.applicationNo}</strong> from trash?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isRestoring}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={confirmRestore}
                            disabled={isRestoring}
                            className="bg-emerald-600 hover:bg-emerald-700 focus:ring-emerald-600"
                        >
                            {isRestoring ? 'Restoring...' : 'Restore Application'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={unassignModalOpen} onOpenChange={setUnassignModalOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Unassign Lead</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to unassign <strong>{unassignTarget?.counsellorName}</strong> from application <strong>{unassignTarget?.applicationNo}</strong>?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isUnassigning}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={confirmUnassignCounsellor}
                            disabled={isUnassigning}
                            className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
                        >
                            {isUnassigning ? 'Unassigning...' : 'Unassign'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default AllApplicationsList;
