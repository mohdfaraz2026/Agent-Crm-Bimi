import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
    Search, X, RefreshCw, Trash2,
    Mail, CheckCircle2, Clock, Send, ArrowLeft, FileText,
    DollarSign, AlertTriangle, CreditCard, Upload, Eye, Download, ChevronDown
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import applicationService from '../../services/applicationService';
import { stageService } from '../../services/stageService';
import { useToast } from '../../components/ui/toast';
import { ROLES } from '../../utils/constants';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel,
    AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
    AlertDialogHeader, AlertDialogTitle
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
/*  Stage Update Modal                            */
/* ────────────────────────────────────────────── */
const StageModal = ({ isOpen, onClose, currentStageRef, currentSubStageRef, onSave, loading }) => {
    const [stages, setStages] = useState([]);
    const [loadingStages, setLoadingStages] = useState(false);
    const [selectedStageId, setSelectedStageId] = useState(currentStageRef || '');
    const [selectedSubStageId, setSelectedSubStageId] = useState(currentSubStageRef || '');

    useEffect(() => {
        setSelectedStageId(currentStageRef || '');
        setSelectedSubStageId(currentSubStageRef || '');
    }, [currentStageRef, currentSubStageRef]);

    useEffect(() => {
        if (!isOpen) return;
        setLoadingStages(true);
        stageService.getStagesWithSubStages()
            .then(res => setStages(res.data || []))
            .catch(() => setStages([]))
            .finally(() => setLoadingStages(false));
    }, [isOpen]);

    if (!isOpen) return null;

    const selectedStage = stages.find(s => s._id === selectedStageId);
    const hasSubStages = selectedStage?.subStages?.length > 0;
    const canSave = !!selectedStageId;

    return (
        <div className={tw("sal-modal-overlay")} onClick={onClose}>
            <div className={tw("sal-modal sal-modal-wide")} onClick={e => e.stopPropagation()} style={{ maxWidth: '520px' }}>
                <div className={tw("sal-modal-header")}>
                    <Clock size={20} />
                    <h3>Update Application Stage</h3>
                    <button onClick={onClose} className={tw("sal-modal-close")}><X size={18} /></button>
                </div>
                <div className={tw("sal-modal-body")}>
                    {loadingStages ? (
                        <div style={{ textAlign: 'center', padding: '2rem', color: '#6b7280' }}>
                            <RefreshCw size={22} className="animate-spin" style={{ margin: '0 auto 0.5rem' }} />
                            <p>Loading stages...</p>
                        </div>
                    ) : stages.length === 0 ? (
                        <p style={{ color: '#9ca3af', textAlign: 'center', padding: '2rem' }}>No stages configured yet.</p>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div>
                                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '0.5rem' }}>
                                    Select Stage
                                </label>
                                <div className={tw("sal-stage-grid")}>
                                    {stages.map((s, i) => (
                                        <button key={s._id}
                                            className={tw(`sal-stage-option ${selectedStageId === s._id ? 'sal-stage-active' : ''}`)}
                                            onClick={() => { setSelectedStageId(s._id); setSelectedSubStageId(''); }}
                                            type="button">
                                            <span className={tw("sal-stage-num")}>#{i + 1}</span>
                                            <span className={tw("sal-stage-label")}>{s.name}</span>
                                            {s.subStages?.length > 0 && (
                                                <span style={{ fontSize: '0.6rem', opacity: 0.75, marginLeft: 'auto' }}>{s.subStages.length} sub</span>
                                            )}
                                            {selectedStageId === s._id && <CheckCircle2 size={14} className={tw("sal-stage-check")} />}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {hasSubStages && selectedStage && (
                                <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: '1rem' }}>
                                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '0.5rem' }}>
                                        Sub-Stage <span style={{ color: '#9ca3af', fontWeight: 400, fontSize: '0.7rem', textTransform: 'none' }}>(optional)</span>
                                    </label>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                        {selectedStage.subStages.map((sub, si) => (
                                            <button key={sub._id} type="button"
                                                onClick={() => setSelectedSubStageId(prev => prev === sub._id ? '' : sub._id)}
                                                style={{
                                                    display: 'flex', alignItems: 'center', gap: '0.75rem',
                                                    padding: '0.55rem 1rem', borderRadius: '0.5rem', border: '1.5px solid',
                                                    borderColor: selectedSubStageId === sub._id ? '#2563eb' : '#e5e7eb',
                                                    background: selectedSubStageId === sub._id ? '#eff6ff' : 'white',
                                                    color: selectedSubStageId === sub._id ? '#1d4ed8' : '#374151',
                                                    fontWeight: selectedSubStageId === sub._id ? 600 : 400,
                                                    cursor: 'pointer', textAlign: 'left', fontSize: '0.85rem'
                                                }}>
                                                <span style={{
                                                    width: '20px', height: '20px', borderRadius: '4px', flexShrink: 0,
                                                    background: selectedSubStageId === sub._id ? '#2563eb' : '#f3f4f6',
                                                    color: selectedSubStageId === sub._id ? 'white' : '#6b7280',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    fontSize: '0.65rem', fontWeight: 700
                                                }}>{si + 1}</span>
                                                {sub.name}
                                                {selectedSubStageId === sub._id && <CheckCircle2 size={14} style={{ marginLeft: 'auto', color: '#2563eb' }} />}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
                <div className={tw("sal-modal-footer")}>
                    <button onClick={onClose} className={tw("sal-btn-secondary")} disabled={loading}>Cancel</button>
                    <button onClick={() => onSave(selectedStageId, selectedSubStageId || null)}
                        className={tw("sal-btn-primary")} disabled={loading || !canSave}>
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

// Added import at the top of the file in the next step, assuming it's done or we'll add it along with the component updates.
const SendMailModal = ({ isOpen, onClose, application, student, onSend, loading }) => {
    const [form, setForm] = useState({
        sentTo: '', cc: '', greeting: DEFAULT_GREETING, messageBody: DEFAULT_MESSAGE, footer: DEFAULT_FOOTER
    });
    const [selectedDocs, setSelectedDocs] = useState([]);
    const [mailSignatures, setMailSignatures] = useState([]);
    const [selectedSignatureId, setSelectedSignatureId] = useState('');
    const [isLoadingSignatures, setIsLoadingSignatures] = useState(false);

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
    const studentDocs = student?.documents || {};
    const docEntries = Object.entries(studentDocs).filter(([key, val]) => {
        if (!val) return false;
        if (typeof val === 'string') return val.length > 0;       // plain string path
        if (typeof val === 'object' && val.path) return true;      // object with path
        return false;
    });

    const getDocName = (key, val) => {
        if (typeof val === 'object' && val.originalName) return val.originalName;
        // Format key as readable name: marksheet_10 → Marksheet 10
        return key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    };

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
                    <h3>Send Application Email</h3>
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
                                            <span>{getDocName(key, val)}</span>
                                        </label>
                                    ))}
                                </div>
                                {selectedDocs.length > 0 && (
                                    <p style={{ fontSize: '0.72rem', color: '#059669', margin: '0.35rem 0 0' }}>
                                        ✓ {selectedDocs.length} document(s) will be attached to the email
                                    </p>
                                )}
                            </>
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
                <div className={tw("sal-modal-header")} style={{ background: 'linear-gradient(135deg, #059669, #10b981)', color: 'white', border: 'none' }}>
                    <FileText size={20} />
                    <h3>Upload Invoice</h3>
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
                                        padding: '0.4rem 0.6rem', background: '#ecfdf5', border: '1px solid #a7f3d0',
                                        borderRadius: '0.375rem', fontSize: '0.8rem'
                                    }}>
                                        <FileText size={14} style={{ color: '#059669', flexShrink: 0 }} />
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
                        style={{ background: 'linear-gradient(135deg, #059669, #10b981)' }}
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
const VisaLetterModal = ({ isOpen, onClose, onSave, loading, app }) => {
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
                <div className={tw("sal-modal-header")} style={{ background: '#7c3aed', color: 'white', border: 'none' }}>
                    <FileText size={20} />
                    <h3 style={{color:'white'}}>Upload Visa Letter</h3>
                    <button onClick={onClose} className={tw("sal-modal-close")} style={{ color: 'rgba(255,255,255,0.7)' }}><X size={18} /></button>
                </div>
                <div className={tw("sal-modal-body")} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    
                    {/* Render previously uploaded documents if they exist */}
                    {app?.visaLetter?.length > 0 && (
                        <div style={{ padding: '0.75rem', background: '#f5f3ff', borderRadius: '0.5rem', border: '1px solid #ddd6fe' }}>
                            <h4 style={{ fontSize: '0.85rem', color: '#5b21b6', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                <CheckCircle2 size={16} /> Currently Uploaded Documents
                            </h4>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                {app.visaLetter.map((f, i) => (
                                    <a key={i} href={`${import.meta.env.VITE_API_URL?.replace('/api', '')}/${f.path}`} 
                                        target="_blank" rel="noopener noreferrer"
                                        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: '#6d28d9', textDecoration: 'none' }}
                                        className="hover:underline"
                                    >
                                        <Download size={14} /> Download File {i + 1}
                                    </a>
                                ))}
                            </div>
                        </div>
                    )}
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
                                        padding: '0.4rem 0.6rem', background: '#faf5ff', border: '1px solid #e9d5ff',
                                        borderRadius: '0.375rem', fontSize: '0.8rem'
                                    }}>
                                        <FileText size={14} style={{ color: '#7c3aed', flexShrink: 0 }} />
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
                        style={{ background: '#7c3aed' }}
                        disabled={loading || files.length === 0}>
                        {loading ? 'Uploading...' : 'Upload Validation'}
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

/* ════════════════════════════════════════════════ */
/*  Main Component: StudentApplicationsList        */
/* ════════════════════════════════════════════════ */
const StudentApplicationsList = () => {
    const { studentId } = useParams();
    const navigate = useNavigate();
    const toast = useToast();
    const { user } = useSelector((state) => state.auth);
    const isMultipleUniversityEnabled =
        String(import.meta.env.VITE_MULTIPLE_UNIVERSITY || "")
            .trim()
            .toLowerCase() === "true";
    const showMailColumns = isMultipleUniversityEnabled && user?.role !== ROLES.AGENT && user?.role !== ROLES.AGENT_STAFF;

    const [student, setStudent] = useState(null);
    const [applications, setApplications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [expandedRows, setExpandedRows] = useState({});

    // Modal states
    const [statusModal, setStatusModal] = useState({ open: false, appId: null, current: '' });
    const [stageModal, setStageModal] = useState({ open: false, appId: null, stageRef: null, subStageRef: null });
    const [mailModal, setMailModal] = useState({ open: false, appId: null, app: null });
    const [deleteConfirm, setDeleteConfirm] = useState({ open: false, appId: null, appNo: '' });
    const [payModal, setPayModal] = useState({ open: false, appId: null });
    const [visaModal, setVisaModal] = useState({ open: false, appId: null });
    const [admissionModal, setAdmissionModal] = useState({ open: false, appId: null });

    const fetchData = useCallback(async () => {
        try {
            setLoading(true);
            const response = await applicationService.getStudentApplications(studentId);
            setStudent(response.data?.student || null);
            setApplications(response.data?.applications || []);
        } catch (err) {
            console.error('Error:', err);
            toast.error(err.response?.data?.message || 'Failed to fetch applications');
        } finally {
            setLoading(false);
        }
    }, [studentId]);

    useEffect(() => { fetchData(); }, [fetchData]);

    // ── Status Update ──
    const handleStatusSave = async (newStatus) => {
        try {
            setActionLoading(true);
            await applicationService.updateStatus(statusModal.appId, newStatus);
            toast.success('Payment status updated');
            setStatusModal({ open: false, appId: null, current: '' });
            fetchData();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to update status');
        } finally { setActionLoading(false); }
    };

    // ── Stage Update ──
    const handleStageSave = async (stageId, subStageId) => {
        try {
            setActionLoading(true);
            await applicationService.updateStage(stageModal.appId, stageId, subStageId);
            toast.success('Stage updated');
            setStageModal({ open: false, appId: null, stageRef: null, subStageRef: null });
            fetchData();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to update stage');
        } finally { setActionLoading(false); }
    };

    // ── Send Mail ──
    const handleSendMail = async (mailData) => {
        try {
            setActionLoading(true);
            await applicationService.sendMail(mailModal.appId, mailData);
            toast.success('Email sent successfully');
            setMailModal({ open: false, appId: null, app: null });
            fetchData();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to send email');
        } finally { setActionLoading(false); }
    };

    // ── Delete ──
    const handleDelete = async () => {
        try {
            setActionLoading(true);
            await applicationService.deleteApplication(deleteConfirm.appId);
            toast.success('Application deleted');
            setDeleteConfirm({ open: false, appId: null, appNo: '' });
            fetchData();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to delete');
        } finally { setActionLoading(false); }
    };

    // ── Payment ──
    const handlePayment = async (formData) => {
        try {
            setActionLoading(true);
            await applicationService.updatePayment(payModal.appId, formData);
            toast.success('Payment recorded successfully');
            setPayModal({ open: false, appId: null });
            fetchData();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to record payment');
        } finally { setActionLoading(false); }
    };

    // ── Visa Letter ──
    const handleVisaLetter = async (formData) => {
        try {
            setActionLoading(true);
            await applicationService.uploadVisaLetter(visaModal.appId, formData);
            toast.success('Visa letter uploaded successfully');
            setVisaModal({ open: false, appId: null });
            fetchData();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to upload visa letter');
        } finally { setActionLoading(false); }
    };

    // ── Admission Letter ──
    const handleAdmissionLetter = async (formData) => {
        try {
            setActionLoading(true);
            await applicationService.uploadAdmissionLetter(admissionModal.appId, formData);
            toast.success('Admission letter uploaded successfully');
            setAdmissionModal({ open: false, appId: null });
            fetchData();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to upload admission letter');
        } finally { setActionLoading(false); }
    };

    const toggleRow = (id) => {
        setExpandedRows(prev => ({ ...prev, [id]: !prev[id] }));
    };

    // Filter
    const filtered = applications.filter(app => {
        if (!searchTerm) return true;
        const s = searchTerm.toLowerCase();
        return (
            app.applicationNo?.toLowerCase().includes(s) ||
            app.programSnapshot?.programName?.toLowerCase().includes(s) ||
            app.programSnapshot?.universityName?.toLowerCase().includes(s) ||
            app.stage?.toLowerCase().includes(s)
        );
    });

    // Badges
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
                {status.charAt(0).toUpperCase() + status.slice(1)}
            </button>
        );
    };

    const StageBadge = ({ stage, stageRef, subStageRef, onClick, disabled }) => {
        const stageName = stageRef?.name || (stage?.includes('→') ? stage.split('→')[0].trim() : stage);
        const subStageName = subStageRef?.name || (stage?.includes('→') ? stage.split('→')[1]?.trim() : null);
        const canEdit = user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN || user?.role === ROLES.COUNSELLOR;
        const isDisabled = !canEdit || disabled;

        return (
            <button
                className={tw(`sal-badge ${!isDisabled ? 'sal-badge-clickable' : ''} sal-badge-indigo`)}
                onClick={!isDisabled ? onClick : undefined}
                disabled={isDisabled}
                style={{ opacity: disabled ? 0.6 : 1, cursor: disabled ? 'not-allowed' : undefined, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', lineHeight: 1.3 }}
            >
                <span>{stageName || 'N/A'}</span>
                {subStageName && <span style={{ fontSize: '0.65rem', opacity: 0.75, fontWeight: 500 }}>{subStageName}</span>}
            </button>
        );
    };

    const SentBadge = ({ isSent }) => (
        <span className={tw(`sal-badge ${isSent ? 'sal-badge-emerald' : 'sal-badge-gray'}`)}>
            {isSent ? '✓ Sent' : 'Not Sent'}
        </span>
    );

    const studentName = student ? `${student.firstName || ''} ${student.lastName || ''}`.trim() : '';

    return (
        <div className="p-4 sm:p-6">
            <PageHeader breadcrumbs={[
                { label: 'Dashboard', link: '/dashboard' },
                { label: 'Applied Students', link: '/applied-students' },
                { label: studentName || 'Student Applications' }
            ]} />

            {/* Header */}
            <div className={tw("sal-header")}>
                <div className={tw("sal-header-left")}>
                    <button onClick={() => navigate('/applied-students')} className={tw("sal-back-btn")}>
                        <ArrowLeft size={20} />
                    </button>
                    <div>
                        <h1 className={tw("sal-title")}>
                            {studentName ? `${studentName}'s Applications` : 'Student Applications'}
                        </h1>
                        {student?.email && <p className={tw("sal-subtitle")}>{student.email}</p>}
                    </div>
                    <span className={tw("sal-count")}>{applications.length}</span>
                </div>
                <div className={tw("sal-header-right")}>
                    <div className={tw("sal-search-wrap")}>
                        <Search size={16} className={tw("sal-search-icon")} />
                        <input type="text" placeholder="Search by App #, Program, Stage..."
                            value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
                            className={tw("sal-search-input")} />
                        {searchTerm && (
                            <button onClick={() => setSearchTerm('')} className={tw("sal-search-clear")}>
                                <X size={14} />
                            </button>
                        )}
                    </div>
                    <button onClick={fetchData} disabled={loading}
                        className={tw("sal-refresh-btn")}>
                        <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                    </button>
                </div>
            </div>

            {/* Loading */}
            {loading && (
                <div className={tw("sal-loading")}>
                    <div className={tw("sal-spinner")} />
                </div>
            )}

            {/* Empty */}
            {!loading && filtered.length === 0 && (
                <div className={tw("sal-empty")}>
                    <FileText size={48} className={tw("sal-empty-icon")} />
                    <h3>No Applications Found</h3>
                    <p>{searchTerm ? 'Try adjusting your search terms' : 'No program applications yet for this student'}</p>
                </div>
            )}

            {/* Mobile Card List */}
            {!loading && filtered.length > 0 && (
                <div className={tw("sal-card-list")}>
                    {filtered.map((app, index) => (
                        <div key={`mob-${app._id}`} className={tw("sal-card")}>
                            <div className={tw("sal-card-header")}>
                                <div className={tw("sal-card-header-left")}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <span className={tw("sal-card-sn")}>#{index + 1}</span>
                                        <span className={tw("sal-card-app-no")}>{app.applicationNo}</span>
                                    </div>
                                    <span className={tw("sal-card-value-sm")} style={{ fontWeight: 600 }}>{app.programSnapshot?.programName || 'N/A'}</span>
                                    <span className={tw("sal-card-value-sm")} style={{ fontSize: '0.75rem' }}>{app.programSnapshot?.universityName || ''}</span>
                                </div>
                            </div>
                            <div className={tw("sal-card-body")}>
                                <div className={tw("sal-card-grid-1")}>
                                    <div className={tw("sal-card-item")}>
                                        <span className={tw("sal-card-label")}>Status</span>
                                        <button 
                                            className="flex justify-between items-center w-full border border-gray-200 rounded-lg p-2.5 bg-gray-50 cursor-pointer hover:bg-gray-100 transition" 
                                            onClick={() => setStatusModal({ open: true, appId: app._id, current: app.paymentStatus })}
                                        >
                                            <StatusBadge status={app.paymentStatus} />
                                            <ChevronDown size={16} className="text-gray-400" />
                                        </button>
                                    </div>
                                    <div className={tw("sal-card-item")}>
                                        <span className={tw("sal-card-label")}>Stage</span>
                                        <button 
                                            className={`flex justify-between items-center w-full border border-gray-200 rounded-lg p-2.5 bg-gray-50 transition ${app.paymentStatus !== 'cancelled' ? 'cursor-pointer hover:bg-gray-100' : 'opacity-60 cursor-not-allowed'}`}
                                            onClick={app.paymentStatus !== 'cancelled' ? () => setStageModal({ open: true, appId: app._id, stageRef: app.stageRef?._id || app.stageRef, subStageRef: app.subStageRef?._id || app.subStageRef }) : undefined}
                                            disabled={app.paymentStatus === 'cancelled'}
                                        >
                                            <StageBadge
                                                stage={app.stage}
                                                stageRef={app.stageRef}
                                                subStageRef={app.subStageRef}
                                            />
                                            <ChevronDown size={16} className="text-gray-400" />
                                        </button>
                                    </div>
                                    <div className={tw("sal-card-item")}>
                                        <span className={tw("sal-card-label")}>Payment Date</span>
                                        <span className={tw("sal-card-value")}>
                                            {app.paymentDate ? new Date(app.paymentDate).toLocaleDateString('en-IN', {
                                                day: '2-digit', month: 'short', year: 'numeric'
                                            }) : '—'}
                                        </span>
                                    </div>
                                    {showMailColumns && (
                                        <div className={tw("sal-card-item")}>
                                            <span className={tw("sal-card-label")}>Mail Sent</span>
                                            <div><SentBadge isSent={app.isSent} /></div>
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className={tw("sal-card-footer")} style={{ flexDirection: 'column', gap: '0.75rem', alignItems: 'stretch' }}>
                                <div className={tw("sal-card-action-group")} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', width: '100%' }}>
                                    
                                    <button className={tw("sal-card-btn")} style={{
                                        opacity: app.paymentStatus === 'cancelled' ? 0.6 : 1,
                                        cursor: app.paymentStatus === 'cancelled' ? 'not-allowed' : 'pointer',
                                        width: '100%', justifyContent: 'center'
                                    }}
                                        onClick={() => setPayModal({ open: true, appId: app._id })}
                                        disabled={app.paymentStatus === 'cancelled'}
                                    >
                                        {app.paymentProof?.length > 0 ? <CheckCircle2 size={15} className="text-emerald-600" /> : <Upload size={15} className="text-gray-500" />}
                                        <span className={app.paymentProof?.length > 0 ? "text-emerald-700 font-semibold" : ""}>
                                            {app.paymentProof?.length > 0 ? 'Invoice Uploaded' : 'Upload Invoice'}
                                        </span>
                                    </button>

                                    {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN || user?.role === ROLES.COUNSELLOR) ? (
                                        <button className={tw("sal-card-btn")} style={{ width: '100%', justifyContent: 'center' }}
                                            onClick={() => setVisaModal({ open: true, appId: app._id, app })}
                                        >
                                            {app.visaLetter?.length > 0 ? <CheckCircle2 size={15} className="text-[#7c3aed]" /> : <Upload size={15} className="text-gray-500" />}
                                            <span className={app.visaLetter?.length > 0 ? "text-[#7c3aed] font-semibold" : ""}>
                                                {app.visaLetter?.length > 0 ? 'Visa Uploaded' : 'Upload Visa'}
                                            </span>
                                        </button>
                                    ) : (
                                        app.visaLetter?.length > 0 && (
                                            <a href={`${import.meta.env.VITE_API_URL?.replace('/api', '')}/${app.visaLetter[0].path}`}
                                                target="_blank" rel="noopener noreferrer" className={tw("sal-card-btn")} style={{ width: '100%', justifyContent: 'center' }}>
                                                <Download size={15} className="text-[#7c3aed]" />
                                                <span className="text-[#7c3aed] font-semibold">Visa</span>
                                            </a>
                                        )
                                    )}

                                    {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN || user?.role === ROLES.COUNSELLOR) ? (
                                        <button className={tw("sal-card-btn")} style={{ width: '100%', justifyContent: 'center' }}
                                            onClick={() => setAdmissionModal({ open: true, appId: app._id, app })}
                                        >
                                            {app.admissionLetter?.length > 0 ? <CheckCircle2 size={15} className="text-[#0369a1]" /> : <Upload size={15} className="text-gray-500" />}
                                            <span className={app.admissionLetter?.length > 0 ? "text-[#0369a1] font-semibold" : ""}>
                                                {app.admissionLetter?.length > 0 ? 'Admission Uploaded' : 'Upload Admission'}
                                            </span>
                                        </button>
                                    ) : (
                                        app.admissionLetter?.length > 0 && (
                                            <a href={`${import.meta.env.VITE_API_URL?.replace('/api', '')}/${app.admissionLetter[0].path}`}
                                                target="_blank" rel="noopener noreferrer" className={tw("sal-card-btn")} style={{ width: '100%', justifyContent: 'center' }}>
                                                <Download size={15} className="text-[#0369a1]" />
                                                <span className="text-[#0369a1] font-semibold">Admission</span>
                                            </a>
                                        )
                                    )}

                                    {showMailColumns && (
                                        <button className={tw("sal-card-btn")}
                                            style={{
                                                cursor: app.paymentStatus === 'cancelled' ? 'not-allowed' : 'pointer',
                                                opacity: app.paymentStatus === 'cancelled' ? 0.6 : 1,
                                                width: '100%', justifyContent: 'center'
                                            }}
                                            onClick={() => setMailModal({ open: true, appId: app._id, app })}
                                            disabled={app.paymentStatus === 'cancelled'}
                                        >
                                            <Mail size={15} /> Mail
                                        </button>
                                    )}
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem', marginTop: '0.25rem' }}>
                                    <button className={tw("sal-card-btn")}
                                        onClick={() => navigate(`/applications/${app._id}`)}>
                                        <Eye size={15} /> View
                                    </button>
                                    
                                    {user?.role !== ROLES.AGENT && user?.role !== ROLES.AGENT_STAFF && (
                                        (user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN || user?.role === ROLES.COUNSELLOR) && app.paymentStatus !== 'paid' ? (
                                            <button className={tw("sal-card-btn-danger")}
                                                onClick={() => setDeleteConfirm({ open: true, appId: app._id, appNo: app.applicationNo })}>
                                                <Trash2 size={15} /> Delete
                                            </button>
                                        ) : (
                                            <div style={{ width: '31px' }} />
                                        )
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Desktop Table */}
            {!loading && filtered.length > 0 && (
                <div className={tw("sal-table-wrap")}>
                    <table className={tw("sal-table")}>
                        <thead>
                            <tr>
                                <th>S.N.</th>
                                <th>App #</th>
                                <th>Program</th>
                                <th>Status</th>
                                <th>Stage</th>
                                <th>Payment Date</th>
                                <th style={{textAlign: 'center'}}>Invoice</th>
                                <th style={{ color: '#7c3aed', textAlign: 'center' }}>Visa Letter</th>
                                <th style={{ color: '#0369a1', textAlign: 'center' }}>Admission Letter</th>
                                {showMailColumns && <th>Send Mail</th>}
                                {showMailColumns && <th>Sent</th>}
                                <th>View</th>
                                {user?.role !== ROLES.AGENT && user?.role !== ROLES.AGENT_STAFF && <th>Action</th>}
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.map((app, index) => (
                                <React.Fragment key={app._id}>
                                    <tr className={tw("sal-row")}>
                                        <td className={tw("sal-sn")}>{index + 1}</td>
                                        <td>
                                            <button className={tw("sal-app-link")}
                                                onClick={() => navigate(`/applications/${app._id}`)}>
                                                {app.applicationNo}
                                            </button>
                                        </td>
                                        <td className={tw("sal-program-cell")}>
                                            <div className={tw("sal-program-name")}>{app.programSnapshot?.programName || 'N/A'}</div>
                                            <div className={tw("sal-university-name")}>{app.programSnapshot?.universityName || ''}</div>
                                        </td>
                                        <td>
                                            <StatusBadge status={app.paymentStatus}
                                                onClick={() => setStatusModal({ open: true, appId: app._id, current: app.paymentStatus })} />
                                        </td>
                                        <td>
                                            <StageBadge
                                                stage={app.stage}
                                                stageRef={app.stageRef}
                                                subStageRef={app.subStageRef}
                                                onClick={app.paymentStatus !== 'cancelled' ? () => setStageModal({ open: true, appId: app._id, stageRef: app.stageRef?._id || app.stageRef, subStageRef: app.subStageRef?._id || app.subStageRef }) : undefined}
                                                disabled={app.paymentStatus === 'cancelled'}
                                            />
                                        </td>
                                        <td className={tw("sal-date")}>
                                            {app.paymentDate ? new Date(app.paymentDate).toLocaleDateString('en-IN', {
                                                day: '2-digit', month: 'short', year: 'numeric'
                                            }) : '—'}
                                        </td>
                                        <td>
                                            <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center', justifyContent: 'center' }}>
                                                {app.paymentStatus === 'paid' && (
                                                    <span className={tw("sal-badge sal-badge-emerald")} style={{ fontSize: '0.72rem', cursor: 'default' }} title="Paid">✓</span>
                                                )}
                                                <button className={tw("sal-mail-btn")} style={{
                                                    background: app.paymentStatus === 'cancelled' ? '#f3f4f6' : '#ecfdf5',
                                                    color: app.paymentStatus === 'cancelled' ? '#9ca3af' : '#059669',
                                                    borderColor: app.paymentStatus === 'cancelled' ? '#e5e7eb' : '#a7f3d0',
                                                    cursor: app.paymentStatus === 'cancelled' ? 'not-allowed' : 'pointer'
                                                }}
                                                    onClick={() => setPayModal({ open: true, appId: app._id })}
                                                    disabled={app.paymentStatus === 'cancelled'}
                                                >
                                                    {app.paymentProof?.length > 0 ? <CheckCircle2 size={15} /> : <Upload size={15} />}
                                                    {app.paymentProof?.length > 0 ? 'Uploaded' : 'Upload'}
                                                </button>
                                            </div>
                                        </td>
                                        <td style={{textAlign: 'center'}}>
                                            {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN || user?.role === ROLES.COUNSELLOR) ? (
                                                <button className={tw("sal-mail-btn")} style={{
                                                    background: '#faf5ff', color: '#7c3aed',
                                                    borderColor: '#c4b5fd', cursor: 'pointer'
                                                }}
                                                    onClick={() => setVisaModal({ open: true, appId: app._id, app })}
                                                >
                                                    {app.visaLetter?.length > 0 ? <CheckCircle2 size={15} /> : <Upload size={15} />}
                                                    {app.visaLetter?.length > 0 ? 'Uploaded' : 'Upload'}
                                                </button>
                                            ) : (
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'center' }}>
                                                    {app.visaLetter?.length > 0 ? (
                                                        <>
                                                            <span className="text-emerald-600 font-bold" style={{fontSize: '10px', textTransform: 'uppercase'}}>Issued</span>
                                                            <a 
                                                                href={`${import.meta.env.VITE_API_URL?.replace('/api', '')}/${app.visaLetter[0].path}`}
                                                                target="_blank" 
                                                                rel="noopener noreferrer"
                                                                style={{fontSize: '10px', color: '#4f46e5', display: 'flex', alignItems: 'center', gap: '4px'}}
                                                                className="hover:underline"
                                                            >
                                                                <Download size={10} /> Download
                                                            </a>
                                                        </>
                                                    ) : (
                                                        <span className="text-gray-400 font-medium" style={{fontSize: '11px'}}>Not Issued</span>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                        {/* Admission Letter */}
                                        <td style={{textAlign: 'center'}}>
                                            {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN || user?.role === ROLES.COUNSELLOR) ? (
                                                <button className={tw("sal-mail-btn")} style={{
                                                    background: '#f0f9ff', color: '#0369a1',
                                                    borderColor: '#7dd3fc', cursor: 'pointer'
                                                }}
                                                    onClick={() => setAdmissionModal({ open: true, appId: app._id, app })}
                                                >
                                                    {app.admissionLetter?.length > 0 ? <CheckCircle2 size={15} /> : <Upload size={15} />}
                                                    {app.admissionLetter?.length > 0 ? 'Uploaded' : 'Upload'}
                                                </button>
                                            ) : (
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'center' }}>
                                                    {app.admissionLetter?.length > 0 ? (
                                                        <>
                                                            <span className="text-emerald-600 font-bold" style={{fontSize: '10px', textTransform: 'uppercase'}}>Issued</span>
                                                            <a 
                                                                href={`${import.meta.env.VITE_API_URL?.replace('/api', '')}/${app.admissionLetter[0].path}`}
                                                                target="_blank" 
                                                                rel="noopener noreferrer"
                                                                style={{fontSize: '10px', color: '#4f46e5', display: 'flex', alignItems: 'center', gap: '4px'}}
                                                                className="hover:underline"
                                                            >
                                                                <Download size={10} /> Download
                                                            </a>
                                                        </>
                                                    ) : (
                                                        <span className="text-gray-400 font-medium" style={{fontSize: '11px'}}>Not Issued</span>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                        {showMailColumns && (
                                            <>
                                                <td>
                                                    <button className={tw("sal-mail-btn")}
                                                        style={{
                                                            cursor: app.paymentStatus === 'cancelled' ? 'not-allowed' : 'pointer',
                                                            opacity: app.paymentStatus === 'cancelled' ? 0.6 : 1
                                                        }}
                                                        onClick={() => setMailModal({ open: true, appId: app._id, app })}
                                                        disabled={app.paymentStatus === 'cancelled'}
                                                    >
                                                        <Mail size={15} /> Send
                                                    </button>
                                                </td>
                                                <td><SentBadge isSent={app.isSent} /></td>
                                            </>
                                        )}
                                        <td>
                                            <button className={tw("sal-mail-btn")} style={{ background: '#eff6ff', color: '#1e40af', borderColor: '#bfdbfe' }}
                                                onClick={() => navigate(`/applications/${app._id}`)}>
                                                <Eye size={15} /> View
                                            </button>
                                        </td>
                                        {user?.role !== ROLES.AGENT && user?.role !== ROLES.AGENT_STAFF && (
                                            <td>
                                                {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN || user?.role === ROLES.COUNSELLOR) && app.paymentStatus !== 'paid' ? (
                                                    <button className={tw("sal-delete-btn")}
                                                        onClick={() => setDeleteConfirm({ open: true, appId: app._id, appNo: app.applicationNo })}>
                                                        <Trash2 size={15} />
                                                    </button>
                                                ) : (
                                                    <span style={{ color: '#d1d5db' }}>—</span>
                                                )}
                                            </td>
                                        )}
                                    </tr>
                                </React.Fragment>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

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
                onSave={handleVisaLetter} loading={actionLoading} app={visaModal.app} />

            <AdmissionLetterModal isOpen={admissionModal.open}
                onClose={() => setAdmissionModal({ open: false, appId: null })}
                onSave={handleAdmissionLetter} loading={actionLoading} app={admissionModal.app} />

            <SendMailModal isOpen={mailModal.open}
                onClose={() => setMailModal({ open: false, appId: null, app: null })}
                application={mailModal.app} student={student}
                onSend={handleSendMail} loading={actionLoading} />

            {/* Delete Confirmation */}
            <AlertDialog open={deleteConfirm.open}
                onOpenChange={(open) => setDeleteConfirm(prev => ({ ...prev, open }))}>
                <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-lg">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2">
                            <AlertTriangle className="text-red-500" size={20} />
                            Delete Application
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete application <strong>{deleteConfirm.appNo}</strong>? This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="flex-col-reverse sm:flex-row">
                        <AlertDialogCancel disabled={actionLoading}>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700" disabled={actionLoading}>
                            {actionLoading ? 'Deleting...' : 'Yes, Delete'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default StudentApplicationsList;
