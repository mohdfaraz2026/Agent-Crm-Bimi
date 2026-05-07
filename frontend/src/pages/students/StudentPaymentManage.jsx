import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    FiUsers, FiDollarSign, FiCalendar, FiFileText, FiPlus, FiArrowLeft,
    FiCheckCircle, FiClock, FiAlertCircle, FiDownload, FiTrash2, FiExternalLink,
    FiSearch, FiGlobe, FiBriefcase, FiFilter, FiChevronDown, FiActivity, FiArrowUpRight, FiUploadCloud, FiPlusCircle,
    FiMenu, FiBell, FiMoreHorizontal, FiFilePlus, FiEye, FiCheck, FiX, FiMail, FiPhone, FiHash, FiEdit3
} from 'react-icons/fi';
import { useSelector } from 'react-redux';
import apiClient from '../../services/apiClient';
import { useToast } from '../../components/ui/toast';
import studentService from '../../services/studentService';
import PageHeader from '../../components/layout/PageHeader';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../../components/ui/dialog';
import './StudentPaymentManage.css';

// ═══════════════════════════════════════
//  CONSTANTS & DATA
// ═══════════════════════════════════════

const FEE_META = {
    tuition_fee: { label: 'Tuition Fee', tag: 'ft-tuition', emoji: '📚' },
    food_accommodation: { label: 'Food & Accommodation', tag: 'ft-food', emoji: '🍽️' },
    e_visa: { label: 'E-Visa', tag: 'ft-visa', emoji: '🛂' },
    visa_extension: { label: 'Visa Extension', tag: 'ft-ext', emoji: '📋' },
    otc: { label: 'OTC', tag: 'ft-otc', emoji: '⚡' },
    combined_payment: { label: 'Combined Payment', tag: 'ft-combined', emoji: '🧾' },
    commission: { label: 'Commission', tag: 'ft-comm', emoji: '💸' },
    other: { label: 'Other Fee', tag: 'ft-other', emoji: '💰' }
};

const getSemesterLabel = (opt) => {
    if (!opt) return 'N/A';

    
    // Format Y1, Y2 etc.
    const yearMatch = String(opt).match(/^Y(\d+)$/);
    if (yearMatch) {
        const y = parseInt(yearMatch[1]);
        return `Year ${y} (Semester ${(y * 2) - 1}-${y * 2})`;
    }
    
    // Format Y1S1, Y2S1 etc.
    const semMatch = String(opt).match(/^Y(\d+)S([12])$/);
    if (semMatch) {
        const y = parseInt(semMatch[1]);
        const s = parseInt(semMatch[2]);
        const actualSem = (y - 1) * 2 + s;
        return `Year ${y} — Semester ${actualSem}`;
    }
    
    return opt;
};

const DEFAULT_FEES = [
    { type: 'tuition_fee', amount: 5000, frequency: 'yearly' },
    { type: 'food_accommodation', amount: 3000, frequency: 'yearly' },
    { type: 'e_visa', amount: 1000, frequency: 'one_time' },
    { type: 'visa_extension', amount: 500, frequency: 'yearly' },
    { type: 'otc', amount: 2000, frequency: 'one_time' },
    { type: 'commission', amount: 300, frequency: 'yearly' }
];

const StudentPaymentManage = () => {
    const { studentId: initialStudentId } = useParams();
    const navigate = useNavigate();
    const { success, error } = useToast();
    const { user } = useSelector((state) => state.auth);

    // ═══════════════════════════════════════
    //  STATE
    // ═══════════════════════════════════════
    const [students, setStudents] = useState([
        {
            id: '',
            name: '',
            university: '',
            agent: '',
            year: 'Year 1',
            semester: 'Semester 1',
            feeStructure: JSON.parse(JSON.stringify(DEFAULT_FEES)),
            transactions: [],
            receipts: []
        }
    ]);

    const [activeIdx, setActiveIdx] = useState(0);
    const [activeTab, setActiveTab] = useState('semester');
    const [loading, setLoading] = useState(false);

    // Modal States
    const [isUnifiedModalOpen, setIsUnifiedModalOpen] = useState(false);
    const [paymentFrequency, setPaymentFrequency] = useState('Semester'); // 'Yearly', 'Semester'
    const [paymentFeeType, setPaymentFeeType] = useState('tuition_fee');
    const [paymentPeriod, setPaymentPeriod] = useState('Y1S1');
    const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false);
    const [selectedReceipt, setSelectedReceipt] = useState(null);
    const [approvalDecision, setApprovalDecision] = useState(null); // 'approve' or 'reject'
    const [hasApplications, setHasApplications] = useState(false);
    const [loadingApps, setLoadingApps] = useState(true);
    const [applications, setApplications] = useState([]);
    const [selectedApp, setSelectedApp] = useState(null);
    
    const [appToConfirm, setAppToConfirm] = useState(null);
    const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
    const [isEditingAppDetails, setIsEditingAppDetails] = useState(false);
    const [isPayoutModalOpen, setIsPayoutModalOpen] = useState(false);
    const [payoutReceipt, setPayoutReceipt] = useState(null); // Temp state for agent payout modal
    const [paymentReceipt, setPaymentReceipt] = useState(null); // Temp state for record payment modal
    const [payouts, setPayouts] = useState([]);
    const [editingPayoutId, setEditingPayoutId] = useState(null);
    const [payoutForm, setPayoutForm] = useState({
        amount: '',
        date: new Date().toISOString().split('T')[0],
        mode: 'bank_transfer',
        note: ''
    });
    const [originalAppDetails, setOriginalAppDetails] = useState(null);
    const [appDetails, setAppDetails] = useState({
        universityName: '',
        programName: '',
        duration: '',
        tuitionFee: 0,
        totalFee: 0,
        totalTuition: 0,
        eVisa: 0,
        visaExtension: 0,
        otc: 0,
        commission: 0,
        customFees: []
    });

    const modalExpectedAmount = useMemo(() => {
        if (!paymentFeeType) return 0;
        
        // Check if it's a custom fee
        const customFee = (appDetails.customFees || []).find(cf => cf.label === paymentFeeType);
        if (customFee) {
            return Number(customFee.amount) || 0;
        }

        // Standard fees
        const fee = DEFAULT_FEES.find(f => f.type === paymentFeeType);
        if (!fee) return 0;

        let baseAmount = 0;
        if (paymentFeeType === 'tuition_fee') baseAmount = Number(appDetails.tuitionFee) || 0;
        else if (paymentFeeType === 'food_accommodation') baseAmount = Number(appDetails.foodAndAccommodation) || 0;
        else if (paymentFeeType === 'visa_extension') baseAmount = Number(appDetails.visaExtension) || 0;
        else if (paymentFeeType === 'e_visa') baseAmount = Number(appDetails.eVisa) || 0;
        else if (paymentFeeType === 'otc') baseAmount = Number(appDetails.otc) || 0;
        else baseAmount = Number(fee.amount) || 0;

        if (paymentFrequency === 'Yearly') {
            return baseAmount;
        } else {
            // Semester tab - if it's a semester-based fee, show half the yearly amount
            if (fee.frequency === 'semester') return baseAmount / 2;
            return baseAmount;
        }
    }, [paymentFeeType, paymentFrequency, appDetails]);

    const handleAddCustomFee = () => {
        setAppDetails(prev => ({
            ...prev,
            customFees: [...(prev.customFees || []), { label: '', amount: 0, scope: 'all' }]
        }));
    };

    const handleRemoveCustomFee = (index) => {
        setAppDetails(prev => ({
            ...prev,
            customFees: prev.customFees.filter((_, i) => i !== index)
        }));
    };

    const handleUpdateCustomFee = (index, field, value) => {
        setAppDetails(prev => ({
            ...prev,
            customFees: prev.customFees.map((f, i) => i === index ? { ...f, [field]: value } : f)
        }));
    };

    const activeStudent = students[activeIdx];
    const durationYears = (() => {
        const _dur = String(appDetails.duration || '').toLowerCase().trim();
        if (_dur.includes('year')) return Math.max(1, parseInt(_dur) || 1);
        if (_dur.includes('month')) return Math.max(1, Math.round((parseInt(_dur) || 12) / 12));
        const n = parseInt(_dur);
        if (!isNaN(n) && n > 0) return n > 4 ? Math.max(1, Math.round(n / 12)) : Math.max(1, n);
        return 1;
    })();

    const scopeOptions = useMemo(() => {
        const opts = [{ value: 'all', label: 'All Semesters' }];
        for (let y = 1; y <= durationYears; y++) {
            opts.push({ value: `Y${y}`, label: `Year ${y}` });
            opts.push({ value: `Y${y}S1`, label: `Year ${y} - Semester ${(y * 2) - 1}` });
            opts.push({ value: `Y${y}S2`, label: `Year ${y} - Semester ${y * 2}` });
        }
        return opts;
    }, [durationYears]);

    const activeCustomFees = useMemo(() => {
        return (appDetails.customFees || []).filter(cf => {
            if (cf.scope === 'all') return true;
            if (cf.scope === paymentPeriod) return true;
            
            // If custom fee is scoped to a Year (e.g. Y1), it should show in Y1S1 and Y1S2 too
            const yearMatch = String(cf.scope).match(/^Y(\d+)$/);
            if (yearMatch) {
                const y = yearMatch[1];
                return String(paymentPeriod).startsWith(`Y${y}`);
            }
            return false;
        });
    }, [appDetails.customFees, paymentPeriod]);
    const toPublicFileUrl = useCallback((filePath) => {
        if (!filePath) return '';
        if (/^(https?:|blob:|data:)/.test(filePath)) return filePath;
        const baseApi = apiClient?.defaults?.baseURL || '';
        const baseOrigin = baseApi.replace(/\/api\/?$/, '');
        const cleanPath = String(filePath).replace(/^\/+/, '');
        return `${baseOrigin}/${cleanPath}`;
    }, []);

    useEffect(() => {
        const fetchStudentData = async () => {
            if (!initialStudentId) return;
            try {
                setLoadingApps(true);
                const response = await studentService.getStudentById(initialStudentId);
                const student = response?.data?.data?.student || response?.data?.student || response?.data;

                if (student) {
                    const hasApp = !!(student?.applicationId || student?.programId || student?.application || student?.program || (Array.isArray(student?.applications) && student?.applications.length > 0));
                    setHasApplications(hasApp);

                    if (!hasApp) {
                        error("Access Denied: Student has no active application");
                        navigate(`/students/${initialStudentId}`);
                        return;
                    }

                    // Update the active student with real data
                    setStudents(prev => {
                        const newStudents = [...prev];
                        newStudents[0] = {
                            ...newStudents[0],
                            id: student.studentId || student.uniqueId || 'N/A', // Prioritize Unique ID
                            name: `${student.firstName} ${student.lastName}`,
                            email: student.email,
                            mobile: student.mobile || student.phone,
                            c_code: student.c_code || student.countryCode || "91",
                            agent: student.referredByName || 'Direct',
                            year: 'Year 1',
                            semester: 'Semester 1'
                        };
                        return newStudents;
                    });

                    const apps = student.applications || [];
                    setApplications(apps);

                    if (apps.length === 1) {
                        // Auto-select if only one application
                        const app = apps[0];
                        setSelectedApp(app);
                        const initialDetails = {
                            universityName: app.programSnapshot?.universityName || app.program?.university?.name || 'N/A',
                            programName: app.programSnapshot?.programName || app.program?.name || 'N/A',
                            duration: app.programSnapshot?.duration || app.program?.duration || 'N/A',
                            tuitionFee: parseFloat(app.programSnapshot?.tuitionFee) || 0,
                            foodAndAccommodation: parseFloat(app.programSnapshot?.foodAndAccommodation) || 0,
                            eVisa: parseFloat(student.paymentOverrides?.eVisa) || 0,
                            visaExtension: parseFloat(student.paymentOverrides?.visaExtension) || 0,
                            otc: parseFloat(student.paymentOverrides?.otc) || 0,
                            commission: parseFloat(student.paymentOverrides?.commission) || 0,
                            customFees: student.customFees || []
                        };
                        setAppDetails(initialDetails);
                    } else {
                        // Check if we have a persisted selection in localStorage
                        const savedAppId = localStorage.getItem(`selectedApp_${initialStudentId}`);
                        if (savedAppId) {
                            const savedApp = apps.find(a => a._id === savedAppId);
                            if (savedApp) {
                                setSelectedApp(savedApp);
                                const initialDetails = {
                                    universityName: savedApp.programSnapshot?.universityName || savedApp.program?.university?.name || 'N/A',
                                    programName: savedApp.programSnapshot?.programName || savedApp.program?.name || 'N/A',
                                    duration: savedApp.programSnapshot?.duration || savedApp.program?.duration || 'N/A',
                                    tuitionFee: parseFloat(savedApp.programSnapshot?.tuitionFee) || 0,
                                    foodAndAccommodation: parseFloat(savedApp.programSnapshot?.foodAndAccommodation) || 0,
                                    eVisa: parseFloat(student.paymentOverrides?.eVisa) || 0,
                                    visaExtension: parseFloat(student.paymentOverrides?.visaExtension) || 0,
                                    otc: parseFloat(student.paymentOverrides?.otc) || 0,
                                    commission: parseFloat(student.paymentOverrides?.commission) || 0,
                                    customFees: student.customFees || []
                                };
                                setAppDetails(initialDetails);
                            }
                        }
                    }
                }
            } catch (err) {
                console.error("Error fetching student applications check:", err);
                setHasApplications(false);
            } finally {
                setLoadingApps(false);
            }
        };
        fetchStudentData();
    }, [initialStudentId, navigate, error]);

    const fetchAgentPayouts = useCallback(async () => {
        if (!initialStudentId) return;
        try {
            const res = await studentService.getAgentPayouts(initialStudentId);
            const list = Array.isArray(res?.data) ? res.data : [];
            setPayouts(list.map((p) => ({
                ...p,
                receipt: p.receiptName || '',
                receiptUrl: toPublicFileUrl(p.receiptUrl)
            })));
        } catch (err) {
            console.error('Failed to fetch agent payouts:', err);
            setPayouts([]);
        }
    }, [initialStudentId, toPublicFileUrl]);

    const fetchFeePayments = useCallback(async () => {
        if (!initialStudentId) return;
        try {
            const res = await studentService.getFeePayments(initialStudentId);
            const list = Array.isArray(res?.data) ? res.data : [];
            // Sync DB fee payments into the student's transactions array
            setStudents(prev => {
                const updated = [...prev];
                updated[0] = {
                    ...updated[0],
                    transactions: list.map(p => ({
                        id: p._id,
                        type: 'credit',
                        feeType: p.feeType,
                        semester: p.semester,
                        frequency: p.frequency,
                        amount: p.amount,
                        date: p.date,
                        mode: p.mode,
                        note: p.note,
                        receipt: p.receiptName || '',
                        receiptUrl: toPublicFileUrl(p.receiptUrl)
                    }))
                };
                return updated;
            });
        } catch (err) {
            console.error('Failed to fetch fee payments:', err);
        }
    }, [initialStudentId, toPublicFileUrl]);



    useEffect(() => {
        fetchAgentPayouts();
        fetchFeePayments();
    }, [fetchAgentPayouts, fetchFeePayments]);

    const handleSelectApplication = (app) => {
        setAppToConfirm(app);
        setIsConfirmModalOpen(true);
    };

    const confirmApplicationSelection = () => {
        if (!appToConfirm) return;
        const app = appToConfirm;
        setSelectedApp(app);

        // Persist selection to localStorage
        localStorage.setItem(`selectedApp_${initialStudentId}`, app._id);

        const details = {
            universityName: app.programSnapshot?.universityName || app.program?.university?.name || 'N/A',
            programName: app.programSnapshot?.programName || app.program?.name || 'N/A',
            duration: app.programSnapshot?.duration || app.program?.duration || 'N/A',
            tuitionFee: parseFloat(app.programSnapshot?.tuitionFee || app.program?.tuitionFee) || 0,
            foodAndAccommodation: parseFloat(app.programSnapshot?.foodAndAccommodation) || 0,
            // Fetch global values from the student record instead of carrying over potentially stale state
            eVisa: parseFloat(activeStudent.paymentOverrides?.eVisa) || 0,
            visaExtension: parseFloat(activeStudent.paymentOverrides?.visaExtension) || 0,
            otc: parseFloat(activeStudent.paymentOverrides?.otc) || 0,
            commission: parseFloat(activeStudent.paymentOverrides?.commission) || 0,
            customFees: activeStudent.customFees || []
        };
        setAppDetails(details);
        // Here you would also update the student's fee structure based on these details
        setStudents(prev => {
            const newStudents = [...prev];
            newStudents[0].university = details.universityName;
            return newStudents;
        });
        setIsConfirmModalOpen(false);
        setAppToConfirm(null);
        success("Application details loaded successfully");
    };

    const handleSaveAppDetails = async () => {
        if (!selectedApp) return;
        try {
            setLoading(true);

            // Save Top 3 to Application
            const appPromise = apiClient.put(`/applications/${selectedApp._id}/program-details`, {
                programSnapshot: {
                    duration: appDetails.duration,
                    tuitionFee: appDetails.tuitionFee,
                    foodAndAccommodation: appDetails.foodAndAccommodation
                }
            });

            // Save Bottom 4 and Custom Fees to Student
            const studentPromise = apiClient.put(`/students/${initialStudentId}/payment-overrides`, {
                paymentOverrides: {
                    eVisa: appDetails.eVisa,
                    visaExtension: appDetails.visaExtension,
                    otc: appDetails.otc,
                    commission: appDetails.commission
                },
                customFees: appDetails.customFees
            });

            const [appRes, studentRes] = await Promise.all([appPromise, studentPromise]);

            if (appRes.data.success && studentRes.data.success) {
                // Update the local applications state
                setApplications(prev => prev.map(app =>
                    app._id === selectedApp._id
                        ? { ...app, programSnapshot: { ...app.programSnapshot, ...appDetails } }
                        : app
                ));

                // Update local student data if needed
                setStudents(prev => prev.map(s =>
                    s._id === initialStudentId
                        ? { ...s, paymentOverrides: studentRes.data.data.paymentOverrides, customFees: studentRes.data.data.customFees }
                        : s
                ));

                setIsEditingAppDetails(false);
                setOriginalAppDetails(null);
                success("All payment details saved successfully");
            }
        } catch (err) {
            console.error("Error saving program details:", err);
            error(err.response?.data?.message || "Failed to save program details");
        } finally {
            setLoading(false);
        }
    };

    const handleCancelEditAppDetails = () => {
        if (originalAppDetails) {
            setAppDetails(originalAppDetails);
        }
        setIsEditingAppDetails(false);
        setOriginalAppDetails(null);
    };

    const toggleEditAppDetails = () => {
        if (!isEditingAppDetails) {
            setOriginalAppDetails({ ...appDetails });
        }
        setIsEditingAppDetails(!isEditingAppDetails);
    };

    // ═══════════════════════════════════════
    //  COMPUTED LOGIC
    // ═══════════════════════════════════════
    const finance = useMemo(() => {
        if (!activeStudent) return null;
        const s = activeStudent;

        // Robustly parse duration into years.
        // DB may store as "1 year", "2 years", "10" (months), "24 months", etc.
        const _dur = String(appDetails.duration || '').toLowerCase().trim();
        let durationYears = 1;
        if (_dur.includes('year')) {
            // "1 year", "2 years" -> take the leading number
            durationYears = Math.max(1, parseInt(_dur) || 1);
        } else if (_dur.includes('month')) {
            // "12 months", "24 months" -> divide by 12
            durationYears = Math.max(1, Math.round((parseInt(_dur) || 12) / 12));
        } else if (!isNaN(parseInt(_dur)) && parseInt(_dur) > 0) {
            // Plain number like "10" or "1" — treat as months if > 4, else years
            const n = parseInt(_dur);
            durationYears = n > 4 ? Math.max(1, Math.round(n / 12)) : Math.max(1, n);
        }

        // Group fields into Per Year and One Time
        const yearlyCosts = (Number(appDetails.tuitionFee) || 0) +
            (Number(appDetails.foodAndAccommodation) || 0) +
            (Number(appDetails.visaExtension) || 0);

        const oneTimeCosts = (Number(appDetails.eVisa) || 0) +
            (Number(appDetails.otc) || 0);

        // Calculate Custom Fees based on scope
        const customFeesTotal = (appDetails.customFees || []).reduce((acc, cf) => {
            const amt = Number(cf.amount) || 0;
            if (cf.scope === 'all') {
                return acc + (amt * durationYears);
            }
            // If scoped to specific year or semester, it's a one-time addition for that total period
            return acc + amt;
        }, 0);

        // Total calculated from duration-based logic (Excluding Commission)
        const total = (yearlyCosts * durationYears) + oneTimeCosts + customFeesTotal;

        const credits = s.transactions.filter(t => t.type === 'credit');
        const paid = credits.reduce((a, t) => a + t.amount, 0);
        const pending = Math.max(0, total - paid);

        // Agent Commission calculation: Multiplied by duration years
        const ret = (Number(appDetails.commission) || 0) * durationYears;

        const pct = total ? Math.round((paid / total) * 100) : 0;

        // per fee head (backward compatibility)
        const perHead = {};
        s.feeStructure.forEach(f => {
            if (f.type === 'service_charge') return;
            const fp = credits.filter(t => t.feeType === f.type).reduce((a, t) => a + t.amount, 0);
            perHead[f.type] = { total: f.amount, paid: fp, pending: Math.max(0, f.amount - fp) };
        });

        // per semester
        const sems = {};
        credits.forEach(t => {
            if (!sems[t.semester]) sems[t.semester] = [];
            sems[t.semester].push(t);
        });

        // Agent Payout Calculations
        const totalPayoutPaid = payouts.reduce((a, p) => a + p.amount, 0);
        const payoutBalance = Math.max(0, ret - totalPayoutPaid);

        return { total, paid, pending, ret, pct, perHead, sems, totalPayoutPaid, payoutBalance };
    }, [activeStudent, appDetails, payouts]);

    const totalPendingReceipts = useMemo(() => {
        return students.reduce((a, s) => a + s.receipts.filter(r => r.status === 'pending').length, 0);
    }, [students]);

    const paymentPeriodOptions = useMemo(() => {
        const options = [];
        if (paymentFrequency === 'Yearly') {
            for (let i = 1; i <= durationYears; i++) options.push(`Y${i}`);
        } else if (paymentFrequency === 'Semester') {
            for (let y = 1; y <= durationYears; y++) {
                options.push(`Y${y}S1`);
                options.push(`Y${y}S2`);
            }
        }
        return options;
    }, [paymentFrequency, durationYears]);

    useEffect(() => {
        if (!paymentPeriodOptions.includes(paymentPeriod)) {
            setPaymentPeriod(paymentPeriodOptions[0] || 'Y1S1');
        }
    }, [paymentPeriodOptions, paymentPeriod]);

    // pendingAmountPlaceholder removed — amount field uses a plain placeholder

    // ═══════════════════════════════════════
    //  ACTIONS
    // ═══════════════════════════════════════
    const handleAddPayment = async (formData) => {
        if (!initialStudentId) return;
        try {
            setLoading(true);
            const fd = new FormData();
            fd.append('feeType', formData.feeType);
            fd.append('semester', formData.semester || '');
            fd.append('frequency', paymentFrequency);
            fd.append('amount', formData.amount);
            fd.append('date', formData.date || '');
            fd.append('mode', formData.mode || 'bank_transfer');
            fd.append('note', formData.note || '');
            fd.append('applicationId', selectedApp?._id || '');
            if (paymentReceipt) fd.append('receipt', paymentReceipt);

            await studentService.createFeePayment(initialStudentId, fd);
            setPaymentReceipt(null);
            success('Payment recorded successfully');
            setIsUnifiedModalOpen(false);
            fetchFeePayments(); // Refresh from DB
        } catch (err) {
            console.error('Error recording payment:', err);
            error(err.response?.data?.message || 'Failed to record payment');
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteTransaction = async (txId) => {
        if (!txId || !initialStudentId) return;
        try {
            setLoading(true);
            await studentService.deleteFeePayment(initialStudentId, txId);
            success('Transaction deleted successfully');
            fetchFeePayments();
        } catch (err) {
            error('Failed to delete transaction');
        } finally {
            setLoading(false);
        }
    };

    const handleApproval = (decision, note) => {
        if (!selectedReceipt) return;
        const newStudents = [...students];
        const student = newStudents[activeIdx];
        const receipt = student.receipts.find(r => r.id === selectedReceipt.id);
        if (!receipt) return;

        receipt.status = decision === 'approve' ? 'approved' : 'rejected';
        receipt.adminNote = note;

        if (decision === 'approve') {
            student.transactions.push({
                id: 'auto_' + receipt.id,
                type: 'credit',
                feeType: receipt.feeType,
                semester: receipt.semester,
                amount: receipt.amount,
                date: receipt.date,
                mode: 'receipt_upload',
                receipt: receipt.filename,
                note: 'Auto-recorded from approved receipt'
            });
        }

        setStudents(newStudents);
        success(`Receipt ${decision}ed successfully`);
        setIsApprovalModalOpen(false);
    };

    // ═══════════════════════════════════════
    //  RENDER HELPERS
    // ═══════════════════════════════════════
    const renderSemesterView = () => {
        const s = activeStudent;
        const nonCommissionTx = s.transactions.filter(t => t.type === 'credit' && t.feeType !== 'commission');
        const periodMap = new Map();

        // Pre-populate years based on duration
        for (let y = 1; y <= durationYears; y++) {
            const pk = `Y${y}`;
            const s1 = (y * 2) - 1;
            const s2 = y * 2;
            periodMap.set(pk, {
                periodKey: pk,
                periodLabel: `Year ${y} (Semester ${s1}-${s2})`,
                periodType: 'year',
                sortOrder: y,
                txs: []
            });
        }

        nonCommissionTx.forEach((tx) => {
            const sem = String(tx.semester || '').trim();
            if (!sem) return;

            let year = null;
            const semMatch = sem.match(/^Y(\d+)S([12])$/i);
            const yearMatch = sem.match(/^Y(\d+)$/i);

            if (semMatch) year = Number(semMatch[1]);
            else if (yearMatch) year = Number(yearMatch[1]);

            if (year) {
                const periodKey = `Y${year}`;
                if (!periodMap.has(periodKey)) {
                    const s1 = (year * 2) - 1;
                    const s2 = year * 2;
                    periodMap.set(periodKey, {
                        periodKey,
                        periodLabel: `Year ${year} (Semester ${s1}-${s2})`,
                        periodType: 'year',
                        sortOrder: year,
                        txs: []
                    });
                }
                periodMap.get(periodKey).txs.push(tx);
            }
        });

        const periodTables = [...periodMap.values()].sort((a, b) => a.sortOrder - b.sortOrder);

        return (
            <div className="space-y-6">
                {periodTables.map((period) => {
                    const semTx = period.txs;
                    const semPaid = semTx.reduce((a, t) => a + t.amount, 0);

                    const feeRows = [];
                    const seenFeeTypes = new Set(semTx.map(t => t.feeType));

                    s.feeStructure.forEach(fee => {
                        if (fee.type === 'commission' || fee.type === 'service_charge') return;
                        const isYearlyPeriod = period.periodType === 'year';
                        const tableYearMatch = String(period.periodKey).match(/^Y(\d+)$/i);
                        const tableYear = tableYearMatch ? Number(tableYearMatch[1]) : null;

                        // Is this fee applicable to this year? 
                        // Standard fees (Tuition, Food etc) usually apply each year if duration allows
                        let isForThisYear = isYearlyPeriod && tableYear !== null && tableYear <= durationYears;

                        let paid = 0;
                        let expected = 0;

                        // Map fee head to the CURRENT values in appDetails (Top Cards)
                        let headAmount = fee.amount;
                        if (fee.type === 'tuition_fee') headAmount = Number(appDetails.tuitionFee) || 0;
                        if (fee.type === 'food_accommodation') headAmount = Number(appDetails.foodAndAccommodation) || 0;
                        if (fee.type === 'e_visa') headAmount = Number(appDetails.eVisa) || 0;
                        if (fee.type === 'visa_extension') headAmount = Number(appDetails.visaExtension) || 0;
                        if (fee.type === 'otc') headAmount = Number(appDetails.otc) || 0;
                        if (fee.type === 'commission') headAmount = Number(appDetails.commission) || 0;

                        if (fee.frequency === 'one_time') {
                            // OTC shows in every year, but E-Visa only in Year 1
                            if (fee.type === 'e_visa' && tableYear > 1) {
                                isForThisYear = false;
                            } else {
                                isForThisYear = true;
                            }
                            
                            // Sum paid across ALL transactions for this specific fee type
                            paid = nonCommissionTx.filter(t => t.feeType === fee.type).reduce((a, t) => a + t.amount, 0);
                            expected = headAmount;
                        } else {
                            // Recurrent fees (semester/yearly) are tracked per year table
                            paid = semTx.filter(t => t.feeType === fee.type).reduce((a, t) => a + t.amount, 0);
                            // headAmount is already the YEARLY total
                            expected = isForThisYear ? headAmount : paid;
                        }

                        if (!isForThisYear && !seenFeeTypes.has(fee.type)) return;

                        const pending = Math.max(0, expected - paid);
                        const meta = FEE_META[fee.type] || { label: fee.type, tag: 'ft-other', emoji: '💰' };
                        feeRows.push({ fee, meta, expected, paid, pending });
                    });

                    // --- Custom Fees Injection ---
                    (appDetails.customFees || []).forEach(cf => {
                        let applies = false;
                        if (cf.scope === 'all') applies = true;
                        else if (cf.scope === period.periodKey) applies = true;
                        else {
                            // 1. If custom fee is scoped to a Year (e.g. Y1), match any period starting with Y1 (like Y1S1)
                            const yMatch = String(cf.scope).match(/^Y(\d+)$/);
                            if (yMatch && String(period.periodKey).startsWith(`Y${yMatch[1]}`)) applies = true;

                            // 2. If custom fee is scoped to a Semester (e.g. Y1S1), match its parent Year period (like Y1)
                            const sMatch = String(cf.scope).match(/^(Y\d+)S[12]$/);
                            if (sMatch && sMatch[1] === period.periodKey) applies = true;
                        }

                        if (!applies) return;

                        // Check if we already have transactions for this custom fee name
                        const paidForThis = semTx.filter(t => t.feeType === cf.label).reduce((a, t) => a + t.amount, 0);

                        feeRows.push({
                            fee: { type: cf.label, frequency: 'other' },
                            meta: { label: cf.label, tag: 'ft-other', emoji: '💰' },
                            expected: Number(cf.amount) || 0,
                            paid: paidForThis,
                            pending: Math.max(0, (Number(cf.amount) || 0) - paidForThis)
                        });
                    });

                    if (feeRows.length === 0) return null;

                    return (
                        <div key={period.periodKey} className="card overflow-hidden">
                            <div className="card-header bg-gray-50/50">
                                <div className="flex items-center gap-4 w-full">
                                    <span className="sem-badge flex items-center gap-2">
                                        <FiCalendar className="w-4 h-4 text-blue-500" /> {period.periodLabel}
                                    </span>
                                    <div className="flex-1 flex justify-end gap-6 text-xs font-mono">
                                        <span className="text-green-600 font-bold">${semPaid.toLocaleString()} received</span>
                                        <span className="text-gray-400">
                                            {period.periodType === 'year' ? 'Year-based payment' : 'Semester-based payment'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <div className="card-body p-0">
                                <table className="w-full">
                                    <thead>
                                        <tr>
                                            <th>Fee Head</th>
                                            <th>Expected</th>
                                            <th>Paid</th>
                                            <th>Pending</th>
                                            <th>Progress</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {feeRows.map((row, i) => {
                                            const pct = row.expected ? Math.min(100, Math.round((row.paid / row.expected) * 100)) : 100;
                                            return (
                                                <tr key={i}>
                                                    <td>
                                                        <div className="flex items-center gap-3">
                                                            <span className="text-lg">{row.meta.emoji}</span>
                                                            <span className="font-semibold text-gray-700">{row.meta.label}</span>
                                                        </div>
                                                    </td>
                                                    <td className="font-mono text-gray-500">${row.expected.toLocaleString()}</td>
                                                    <td className="font-mono font-bold text-green-600">${row.paid.toLocaleString()}</td>
                                                    <td className="font-mono text-orange-600">
                                                        {row.pending > 0 ? `$${row.pending.toLocaleString()}` : '—'}
                                                    </td>
                                                    <td className="w-40">
                                                        <div className="flex items-center gap-2">
                                                            <div className="flex-1 bg-gray-100 h-1.5 rounded-full overflow-hidden">
                                                                <div className="h-full bg-green-500" style={{ width: `${pct}%` }}></div>
                                                            </div>
                                                            <span className="text-[10px] font-mono text-gray-400">{pct}%</span>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <span className={`status-badge ${row.pending <= 0 ? 'sb-active' : 'sb-pending'}`}>
                                                            {row.pending <= 0 ? 'COMPLETED' : 'PARTIAL'}
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    );
                })}
                {periodTables.length === 0 && (
                    <div className="card p-10 text-center text-gray-400 italic">No semester/year payments recorded yet.</div>
                )}
            </div>
        );
    };

    const renderAgentPayoutView = () => {
        const { ret: totalComm, totalPayoutPaid: totalPaid, payoutBalance: balance } = finance;
        const handleViewPayoutReceipt = (payout) => {
            if (!payout?.receiptUrl) return;
            window.open(payout.receiptUrl, '_blank', 'noopener,noreferrer');
        };
        const openCreatePayoutModal = () => {
            setEditingPayoutId(null);
            setPayoutReceipt(null);
            setPayoutForm({
                amount: '',
                date: new Date().toISOString().split('T')[0],
                mode: 'bank_transfer',
                note: ''
            });
            setIsPayoutModalOpen(true);
        };
        const openEditPayoutModal = (payout) => {
            setEditingPayoutId(payout._id || null);
            setPayoutReceipt(null);
            setPayoutForm({
                amount: payout.amount || '',
                date: payout.date || new Date().toISOString().split('T')[0],
                mode: payout.mode || 'bank_transfer',
                note: payout.note || ''
            });
            setIsPayoutModalOpen(true);
        };

        return (
            <div className="space-y-6">
                {/* Summary Cards for Payout */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-5 border border-gray-100 rounded-2xl bg-white shadow-sm">
                        <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Total Commission</div>
                        <div className="text-2xl font-black text-gray-900 font-mono">${totalComm.toLocaleString()}</div>
                    </div>
                    <div className="p-5 border border-green-100 rounded-2xl bg-green-50 shadow-sm">
                        <div className="text-[10px] font-bold text-green-600 uppercase tracking-widest mb-1">Paid to Agent</div>
                        <div className="text-2xl font-black text-green-700 font-mono">${totalPaid.toLocaleString()}</div>
                    </div>
                    <div className="p-5 border border-orange-100 rounded-2xl bg-orange-50 shadow-sm">
                        <div className="text-[10px] font-bold text-orange-600 uppercase tracking-widest mb-1">Remaining Payout</div>
                        <div className="text-2xl font-black text-orange-700 font-mono">${balance.toLocaleString()}</div>
                    </div>
                </div>

                <div className="card">
                    <div className="card-header flex justify-between items-center">
                        <h3 className="card-title font-bold text-lg">💸 Payout History</h3>
                        <button
                            onClick={openCreatePayoutModal}
                            className="px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700 transition-all flex items-center gap-2"
                        >
                            <FiPlus className="w-3 h-3" /> Record Payout
                        </button>
                    </div>
                    <div className="card-body p-0">
                        <div className="fee-table-wrap">
                            <table className="w-full">
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        <th>Amount</th>
                                        <th>Mode</th>
                                        <th>Reference/Note</th>
                                        <th>Payment Receipt</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {payouts.map((p, idx) => (
                                        <tr key={p._id || idx}>
                                            <td className="font-mono text-gray-500">{p.date}</td>
                                            <td className="font-mono font-bold text-blue-600">${p.amount.toLocaleString()}</td>
                                            <td className="uppercase text-[10px] font-bold text-gray-400">{p.mode.replace('_', ' ')}</td>
                                            <td className="text-xs text-gray-600">{p.note || '—'}</td>
                                            <td>
                                                {p.receipt ? (
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            onClick={() => handleViewPayoutReceipt(p)}
                                                            className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold rounded-md border border-blue-200 text-blue-600 hover:bg-blue-50"
                                                        >
                                                            <FiEye className="w-3 h-3" /> View
                                                        </button>
                                                        <a
                                                            href={p.receiptUrl}
                                                            download={p.receipt}
                                                            className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold rounded-md border border-green-200 text-green-600 hover:bg-green-50"
                                                        >
                                                            <FiDownload className="w-3 h-3" /> Download
                                                        </a>
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-gray-400">—</span>
                                                )}
                                            </td>
                                            <td>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        onClick={() => openEditPayoutModal(p)}
                                                        className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold rounded-md border border-amber-200 text-amber-700 hover:bg-amber-50"
                                                    >
                                                        <FiEdit3 className="w-3 h-3" /> Edit
                                                    </button>
                                                    <button
                                                        onClick={async () => {
                                                            if (!p?._id || !initialStudentId) return;
                                                            try {
                                                                await studentService.deleteAgentPayout(initialStudentId, p._id);
                                                                await fetchAgentPayouts();
                                                                success('Agent payout deleted successfully');
                                                            } catch (err) {
                                                                error('Failed to delete payout');
                                                            }
                                                        }}
                                                        className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold rounded-md border border-red-200 text-red-600 hover:bg-red-50"
                                                    >
                                                        <FiTrash2 className="w-3 h-3" /> Delete
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    {payouts.length === 0 && (
                                        <tr>
                                            <td colSpan="6" className="p-10 text-center text-gray-400 italic">No payouts recorded yet.</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    if (!activeStudent) return <div className="p-8 text-center">Loading student data...</div>;

    return (
        <div className="payment-manage-page min-h-screen pb-20">
            {/* Navigation Header (Same as main CRM) */}
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Students', link: '/students' },
                    { label: activeStudent.name, link: `/students/${initialStudentId}` },
                    { label: 'Payments' }
                ]}
            />

            <div className="page max-w-[1400px]">
                {/* ─── STUDENT PROFILE HEADER ─── */}
                <div className="card p-6 mb-6">
                    <div className="flex items-center gap-6">
                        <div className="profile-ava w-16 h-16 rounded-2xl text-2xl">
                            {activeStudent.name.split(' ').map(n => n[0]).join('')}
                        </div>
                        <div className="profile-info flex-1">
                            <div className="profile-name text-2xl font-bold text-gray-900 mb-1">{activeStudent.name}</div>
                            <div className="profile-meta flex flex-wrap gap-x-6 gap-y-2">
                                {activeStudent.id && (
                                    <div className="p-meta-item flex items-center gap-2 text-xs text-gray-500 font-bold">
                                        <FiHash className="text-blue-500 w-3.5 h-3.5" /> {activeStudent.id}
                                    </div>
                                )}
                                {activeStudent.email && (
                                    <div className="p-meta-item flex items-center gap-2 text-xs text-gray-500 font-bold">
                                        <FiMail className="text-purple-500 w-3.5 h-3.5" /> {activeStudent.email}
                                    </div>
                                )}
                                {activeStudent.mobile && (
                                    <div className="p-meta-item flex items-center gap-2 text-xs text-gray-500 font-bold">
                                        <FiPhone className="text-green-500 w-3.5 h-3.5" /> +{activeStudent.c_code} {activeStudent.mobile}
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            {selectedApp && (
                                <button
                                    onClick={() => { setIsUnifiedModalOpen(true); }}
                                    className="px-6 py-2.5 bg-blue-600 text-white text-sm font-bold rounded-xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 flex items-center gap-2 whitespace-nowrap"
                                >
                                    <FiPlus className="w-4 h-4" /> Record Payment
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {/* ─── APPLICATION SELECTION & PROGRAM DETAILS ─── */}
                <div className="card p-6 mb-6">
                    {!selectedApp ? (
                        <div className="space-y-4">
                            <div className="flex items-center gap-3 text-orange-600">
                                <FiAlertCircle className="w-5 h-5" />
                                <span className="font-bold">Multiple applications found. Please select one to manage payments.</span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {applications.map((app, idx) => (
                                    <div
                                        key={idx}
                                        onClick={() => handleSelectApplication(app)}
                                        className="p-5 border border-gray-100 rounded-2xl bg-gray-50 hover:border-blue-400 hover:bg-blue-50/50 cursor-pointer transition-all shadow-sm hover:shadow-md group"
                                    >
                                        <div className="font-bold text-gray-900 mb-1 group-hover:text-blue-700 transition-colors">{app.programSnapshot?.programName || app.program?.name || "Program N/A"}</div>
                                        <div className="text-xs text-gray-400 font-medium mb-4">{app.programSnapshot?.universityName || app.program?.university?.name || "University N/A"}</div>

                                        <div className="grid grid-cols-2 gap-y-3 pt-3 border-t border-gray-200/60">
                                            <div>
                                                <div className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">Duration</div>
                                                <div className="text-xs font-bold text-gray-700">{app.programSnapshot?.duration || "N/A"}</div>
                                            </div>
                                            <div>
                                                <div className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">Tuition</div>
                                                <div className="text-xs font-bold text-green-600 font-mono">${(app.programSnapshot?.tuitionFee || 0).toLocaleString()}</div>
                                            </div>
                                            <div>
                                                <div className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">Total Fee</div>
                                                <div className="text-xs font-bold text-blue-600 font-mono">${(app.programSnapshot?.totalFee || 0).toLocaleString()}</div>
                                            </div>
                                            <div>
                                                <div className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">Total Tuition</div>
                                                <div className="text-xs font-bold text-indigo-600 font-mono">${(app.programSnapshot?.totalTuition || 0).toLocaleString()}</div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-50 pb-4">
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
                                        <FiGlobe className="w-6 h-6" />
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-gray-900">{appDetails.universityName}</h3>
                                        <p className="text-sm text-gray-500 font-medium">{appDetails.programName}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    {applications.length > 1 && (
                                        <button
                                            onClick={() => {
                                                setSelectedApp(null);
                                                localStorage.removeItem(`selectedApp_${initialStudentId}`);
                                            }}
                                            className="px-4 py-2 text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-all"
                                        >
                                            Change Application
                                        </button>
                                    )}
                                    <button
                                        onClick={toggleEditAppDetails}
                                        className={`p-2 rounded-lg transition-all ${isEditingAppDetails ? 'bg-orange-100 text-orange-600' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                                    >
                                        <FiEdit3 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Duration</label>
                                    {isEditingAppDetails ? (
                                        <input
                                            type="text"
                                            className="w-full text-sm font-bold text-gray-900 border-b border-blue-200 focus:border-blue-500 outline-none py-0.5"
                                            value={appDetails.duration}
                                            onChange={(e) => setAppDetails({ ...appDetails, duration: e.target.value })}
                                        />
                                    ) : (
                                        <div className="text-sm font-bold text-gray-900">{appDetails.duration}</div>
                                    )}
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Tuition Fee</label>
                                    {isEditingAppDetails ? (
                                        <div className="flex items-center text-sm font-bold text-gray-900">
                                            <span className="mr-1">$</span>
                                            <input
                                                type="number"
                                                className="w-full border-b border-blue-200 focus:border-blue-500 outline-none py-0.5"
                                                value={appDetails.tuitionFee}
                                                onChange={(e) => setAppDetails({ ...appDetails, tuitionFee: e.target.value })}
                                            />
                                        </div>
                                    ) : (
                                        <div className="text-sm font-bold text-gray-900 font-mono">${(appDetails.tuitionFee || 0).toLocaleString()}</div>
                                    )}
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Food and Accommodation</label>
                                    {isEditingAppDetails ? (
                                        <div className="flex items-center text-sm font-bold text-gray-900">
                                            <span className="mr-1">$</span>
                                            <input
                                                type="number"
                                                className="w-full border-b border-blue-200 focus:border-blue-500 outline-none py-0.5"
                                                value={appDetails.foodAndAccommodation}
                                                onChange={(e) => setAppDetails({ ...appDetails, foodAndAccommodation: e.target.value })}
                                            />
                                        </div>
                                    ) : (
                                        <div className="text-sm font-bold text-gray-900 font-mono">${(appDetails.foodAndAccommodation || 0).toLocaleString()}</div>
                                    )}
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Agent Commission</label>
                                    {isEditingAppDetails ? (
                                        <div className="flex items-center text-sm font-bold text-gray-900">
                                            <span className="mr-1">$</span>
                                            <input
                                                type="number"
                                                className="w-full border-b border-blue-200 focus:border-blue-500 outline-none py-0.5"
                                                value={appDetails.commission}
                                                onChange={(e) => setAppDetails({ ...appDetails, commission: e.target.value })}
                                            />
                                        </div>
                                    ) : (
                                        <div className="text-sm font-bold text-gray-900 font-mono">${(appDetails.commission || 0).toLocaleString()}</div>
                                    )}
                                </div>
                            </div>

                            {/* DASHED SEPARATOR */}
                            <div className="border-t border-dashed border-gray-200 my-4"></div>

                            <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">E-Visa</label>
                                    {isEditingAppDetails ? (
                                        <div className="flex items-center text-sm font-bold text-gray-900">
                                            <span className="mr-1">$</span>
                                            <input
                                                type="number"
                                                className="w-full border-b border-blue-200 focus:border-blue-500 outline-none py-0.5"
                                                value={appDetails.eVisa}
                                                onChange={(e) => setAppDetails({ ...appDetails, eVisa: e.target.value })}
                                            />
                                        </div>
                                    ) : (
                                        <div className="text-sm font-bold text-gray-900 font-mono">${(appDetails.eVisa || 0).toLocaleString()}</div>
                                    )}
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Visa Extension</label>
                                    {isEditingAppDetails ? (
                                        <div className="flex items-center text-sm font-bold text-gray-900">
                                            <span className="mr-1">$</span>
                                            <input
                                                type="number"
                                                className="w-full border-b border-blue-200 focus:border-blue-500 outline-none py-0.5"
                                                value={appDetails.visaExtension}
                                                onChange={(e) => setAppDetails({ ...appDetails, visaExtension: e.target.value })}
                                            />
                                        </div>
                                    ) : (
                                        <div className="text-sm font-bold text-gray-900 font-mono">${(appDetails.visaExtension || 0).toLocaleString()}</div>
                                    )}
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">OTC</label>
                                    {isEditingAppDetails ? (
                                        <div className="flex items-center text-sm font-bold text-gray-900">
                                            <span className="mr-1">$</span>
                                            <input
                                                type="number"
                                                className="w-full border-b border-blue-200 focus:border-blue-500 outline-none py-0.5"
                                                value={appDetails.otc}
                                                onChange={(e) => setAppDetails({ ...appDetails, otc: e.target.value })}
                                            />
                                        </div>
                                    ) : (
                                        <div className="text-sm font-bold text-gray-900 font-mono">${(appDetails.otc || 0).toLocaleString()}</div>
                                    )}
                                </div>
                            </div>

                            {/* CUSTOM FEES SECTION */}
                            {(appDetails.customFees?.length > 0 || isEditingAppDetails) && (
                                <>
                                    <div className="border-t border-dashed border-gray-100 my-4"></div>
                                    <div className="space-y-6">
                                        <div className="flex justify-between items-center">
                                            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Custom Additional Fees</label>
                                            {isEditingAppDetails && (
                                                <button 
                                                    onClick={handleAddCustomFee}
                                                    className="px-4 py-2 bg-blue-600 text-white text-[10px] font-bold rounded-xl hover:bg-blue-700 transition-all flex items-center gap-2 shadow-lg shadow-blue-100"
                                                >
                                                    <FiPlus className="w-3.5 h-3.5" /> ADD NEW FIELD
                                                </button>
                                            )}
                                        </div>
                                        
                                        <div className="space-y-6">
                                            {(appDetails.customFees || []).map((fee, idx) => (
                                                <div key={idx} className="grid grid-cols-2 md:grid-cols-4 gap-6 items-start">
                                                    <div className="space-y-1">
                                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Fee Label</label>
                                                        {isEditingAppDetails ? (
                                                            <input 
                                                                className="w-full text-sm font-bold text-gray-900 border-b border-blue-200 focus:border-blue-500 outline-none py-0.5"
                                                                placeholder="e.g. Library Fee"
                                                                value={fee.label}
                                                                onChange={(e) => handleUpdateCustomFee(idx, 'label', e.target.value)}
                                                            />
                                                        ) : (
                                                            <div className="text-sm font-bold text-gray-900">{fee.label}</div>
                                                        )}
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Amount</label>
                                                        {isEditingAppDetails ? (
                                                            <div className="flex items-center text-sm font-bold text-gray-900">
                                                                <span className="mr-1">$</span>
                                                                <input 
                                                                    type="number" 
                                                                    className="w-full border-b border-blue-200 focus:border-blue-500 outline-none py-0.5" 
                                                                    value={fee.amount}
                                                                    onChange={(e) => handleUpdateCustomFee(idx, 'amount', e.target.value)}
                                                                />
                                                            </div>
                                                        ) : (
                                                            <div className="text-sm font-bold text-gray-900 font-mono">${(Number(fee.amount) || 0).toLocaleString()}</div>
                                                        )}
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Scope / Period</label>
                                                        {isEditingAppDetails ? (
                                                            <select 
                                                                className="w-full text-xs font-bold text-blue-600 border-b border-blue-200 focus:border-blue-500 outline-none py-1 bg-transparent cursor-pointer"
                                                                value={fee.scope}
                                                                onChange={(e) => handleUpdateCustomFee(idx, 'scope', e.target.value)}
                                                            >
                                                                {scopeOptions.map(opt => (
                                                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                                                ))}
                                                            </select>
                                                        ) : (
                                                            <div className="text-xs font-bold text-gray-500">{scopeOptions.find(o => o.value === fee.scope)?.label || fee.scope}</div>
                                                        )}
                                                    </div>
                                                    {isEditingAppDetails && (
                                                        <div className="flex items-end h-full pb-1">
                                                            <button 
                                                                onClick={() => handleRemoveCustomFee(idx)} 
                                                                className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                                                title="Delete Field"
                                                            >
                                                                <FiTrash2 className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                            {isEditingAppDetails && appDetails.customFees?.length === 0 && (
                                                <div className="py-8 text-center border-2 border-dashed border-gray-100 rounded-2xl text-gray-400 text-xs italic">
                                                    No custom fields added yet.
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </>
                            )}

                            {isEditingAppDetails && (
                                <div className="flex items-center justify-end gap-2 mt-6 pt-4 border-t border-gray-50">
                                    <button
                                        onClick={handleCancelEditAppDetails}
                                        className="px-4 py-1.5 border border-gray-200 text-gray-500 text-xs font-bold rounded-lg hover:bg-gray-50 transition-all flex items-center gap-2"
                                    >
                                        <FiX className="w-3 h-3" /> Cancel
                                    </button>
                                    <button
                                        onClick={handleSaveAppDetails}
                                        className="px-5 py-1.5 bg-green-600 text-white text-xs font-bold rounded-lg hover:bg-green-700 transition-all flex items-center gap-2"
                                    >
                                        <FiCheck className="w-3 h-3" /> Save
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {selectedApp && finance && (
                    <>
                        {/* ─── SUMMARY GRID ─── */}
                        <div className="summary-grid mb-6">
                    <div className="sum-card sum-total">
                        <div className="sum-label">Total Fees</div>
                        <div className="sum-value">${finance.total.toLocaleString()}</div>
                    </div>
                    <div className="sum-card sum-paid">
                        <div className="sum-label">Paid</div>
                        <div className="sum-value">${finance.paid.toLocaleString()}</div>
                    </div>
                    <div className="sum-card sum-pending">
                        <div className="sum-label">Pending Amount</div>
                        <div className="sum-value">${finance.pending.toLocaleString()}</div>
                    </div>
                    <div className="sum-card sum-return">
                        <div className="sum-label">Agent Commission</div>
                        <div className="sum-value">${finance.ret.toLocaleString()}</div>
                    </div>
                </div>

                {/* ─── TABS ─── */}
                <div className="tabs mb-6">
                    <button className={`tab-btn ${activeTab === 'semester' ? 'active' : ''}`} onClick={() => setActiveTab('semester')}>
                        📅 Semester/Year View
                    </button>
                    <button className={`tab-btn ${activeTab === 'transactions' ? 'active' : ''}`} onClick={() => setActiveTab('transactions')}>
                        📄 Transactions <span className="tb-count ml-2">{activeStudent.transactions.filter(t => t.feeType !== 'commission').length}</span>
                    </button>
                    <button className={`tab-btn ${activeTab === 'agent_payout' ? 'active' : ''}`} onClick={() => setActiveTab('agent_payout')}>
                        💸 Agent Payout
                    </button>
                </div>

                {/* ─── TWO COLUMN LAYOUT (Conditional Sidebar) ─── */}
                <div className="grid grid-cols-1 gap-4 mb-6">
                    <div className="tab-content-area">
                        {activeTab === 'semester' && renderSemesterView()}
                        {activeTab === 'agent_payout' && renderAgentPayoutView()}

                        {activeTab === 'transactions' && (
                            <div className="card">
                                <div className="card-header">
                                    <h3 className="card-title font-bold text-lg">📋 Transaction History</h3>
                                    <button className="btn btn-primary btn-sm" onClick={() => { setIsUnifiedModalOpen(true); }}>⊕ Record</button>
                                </div>
                                <div className="card-body p-0">
                                    <div className="fee-table-wrap">
                                        <table className="w-full">
                                            <thead>
                                                <tr>
                                                    <th>Date</th>
                                                    <th>Fee Type</th>
                                                    <th>Semester</th>
                                                    <th>Mode</th>
                                                    <th>Amount</th>
                                                    <th>Status</th>
                                                    <th>Receipt</th>
                                                    <th>Action</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {activeStudent.transactions.filter(tx => tx.feeType !== 'commission').map((tx, idx) => (
                                                    <tr key={idx}>
                                                        <td className="font-mono text-gray-500">{tx.date}</td>
                                                        <td>
                                                            <span className={`fee-tag ${FEE_META[tx.feeType]?.tag || 'ft-tuition'}`}>
                                                                {FEE_META[tx.feeType]?.label || tx.feeType}
                                                            </span>
                                                        </td>
                                                        <td className="text-xs font-semibold text-gray-400">
                                                            {getSemesterLabel(tx.semester)}
                                                        </td>
                                                        <td className="uppercase text-[10px] font-bold text-gray-400 tracking-tighter">{tx.mode.replace('_', ' ')}</td>
                                                        <td className="font-mono font-bold text-green-600">${tx.amount.toLocaleString()}</td>
                                                        <td>
                                                            <span className="status-badge sb-active">COMPLETED</span>
                                                        </td>
                                                        <td>
                                                            {tx.receipt ? (
                                                                <div className="flex items-center gap-1">
                                                                    <button
                                                                        onClick={() => window.open(tx.receiptUrl, '_blank')}
                                                                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded"
                                                                        title="View Receipt"
                                                                    >
                                                                        <FiEye className="w-3.5 h-3.5" />
                                                                    </button>
                                                                    <a
                                                                        href={tx.receiptUrl}
                                                                        download={tx.receipt}
                                                                        className="p-1.5 text-green-600 hover:bg-green-50 rounded"
                                                                        title="Download"
                                                                    >
                                                                        <FiDownload className="w-3.5 h-3.5" />
                                                                    </a>
                                                                </div>
                                                            ) : '—'}
                                                        </td>
                                                        <td>
                                                            <button
                                                                onClick={() => handleDeleteTransaction(tx.id)}
                                                                className="p-1.5 text-red-500 hover:bg-red-50 rounded"
                                                                title="Delete"
                                                            >
                                                                <FiTrash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </>
        )}
    </div>

            {/* ════════════════ MODALS ════════════════ */}

            {/* ════════════════ UNIFIED MODAL ════════════════ */}
            <Dialog open={isUnifiedModalOpen} onOpenChange={setIsUnifiedModalOpen}>
                <DialogContent className="bg-white rounded-xl sm:max-w-2xl p-0 overflow-hidden border border-gray-200 shadow-xl max-h-[90vh] flex flex-col">
                    {/* Modal Header */}
                    <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex justify-between items-center shrink-0">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-200">
                                <FiDollarSign className="w-5 h-5" />
                            </div>
                            <div>
                                <DialogTitle className="text-lg font-bold text-gray-900">Record Student Payment</DialogTitle>
                                <p className="text-xs text-gray-500 font-medium">Add a new fee transaction for this student</p>
                            </div>
                        </div>
                    </div>

                    <div className="p-6 space-y-5 overflow-y-auto flex-1 custom-scrollbar">
                        <>
                                {/* Frequency Tabs inside Payment */}
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Payment Frequency</label>
                                    <div className="flex bg-gray-100 rounded-lg p-1 gap-1">
                                        {['Yearly', 'Semester'].map(f => (
                                            <button
                                                key={f}
                                                className={`flex-1 py-2 rounded text-xs font-bold transition-all ${paymentFrequency === f ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                                                onClick={() => setPaymentFrequency(f)}
                                            >
                                                {f}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-gray-500 uppercase">
                                            {paymentFrequency === 'Yearly' ? 'Select Year' : 'Select Semester'}
                                        </label>
                                        <select
                                            id="u-semester"
                                            value={paymentPeriod}
                                            onChange={(e) => setPaymentPeriod(e.target.value)}
                                            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:border-blue-500 outline-none"
                                        >
                                            {paymentPeriodOptions.map((opt) => (
                                                <option key={opt} value={opt}>
                                                    {getSemesterLabel(opt)}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-gray-500 uppercase">Fee Type *</label>
                                        <select
                                            id="u-feeType"
                                            value={paymentFeeType}
                                            onChange={(e) => setPaymentFeeType(e.target.value)}
                                            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:border-blue-500 outline-none"
                                        >
                                            {DEFAULT_FEES.filter(f => f.type !== 'commission').map(f => (
                                                <option key={f.type} value={f.type}>{FEE_META[f.type]?.label || f.type}</option>
                                            ))}
                                            {activeCustomFees.map((cf, i) => (
                                                <option key={`cf-${i}`} value={cf.label}>{cf.label}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-gray-500 uppercase">Amount (USD) *</label>
                                        <input 
                                            id="u-amount" 
                                            type="number" 
                                            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:border-blue-500 outline-none" 
                                            placeholder={modalExpectedAmount > 0 ? `Expected: $${modalExpectedAmount.toLocaleString()}` : "0.00"} 
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-gray-500 uppercase">Payment Date</label>
                                        <input id="u-date" type="date" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" defaultValue={new Date().toISOString().split('T')[0]} />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-gray-500 uppercase">Mode</label>
                                        <select id="u-mode" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:border-blue-500 outline-none">
                                            <option value="bank_transfer">Bank Transfer</option>
                                            <option value="online">Online</option>
                                            <option value="cash">Cash</option>
                                            <option value="other">Other</option>
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-gray-500 uppercase">Note</label>
                                        <input id="u-note" type="text" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="Optional reference" />
                                    </div>
                                </div>

                                {/* Integrated Receipt Upload Zone */}
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-gray-500 uppercase">Upload Receipt Proof</label>
                                    <input
                                        type="file"
                                        id="u-receipt-input"
                                        className="hidden"
                                        onChange={(e) => setPaymentReceipt(e.target.files[0])}
                                    />
                                    <div
                                        onClick={() => document.getElementById('u-receipt-input').click()}
                                        className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all group ${paymentReceipt ? 'border-green-400 bg-green-50' : 'border-gray-100 hover:border-blue-400 hover:bg-blue-50/50'}`}
                                    >
                                        {paymentReceipt ? (
                                            <>
                                                <FiCheckCircle className="w-8 h-8 text-green-500 mx-auto mb-2" />
                                                <p className="text-xs font-bold text-green-700">{paymentReceipt.name}</p>
                                                <p className="text-[10px] text-green-500 mt-1">File attached successfully</p>
                                            </>
                                        ) : (
                                            <>
                                                <FiUploadCloud className="w-8 h-8 text-gray-300 group-hover:text-blue-500 mx-auto mb-2" />
                                                <p className="text-xs font-bold text-gray-600">Drop receipt here or click to browse</p>
                                                <p className="text-[10px] text-gray-400 mt-1">PDF, JPG, PNG — max 5MB</p>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </>
                    </div>

                    <DialogFooter className="p-4 border-t border-gray-100 bg-gray-50 flex gap-3 shrink-0">
                        <button className="flex-1 px-4 py-2.5 border border-gray-300 bg-white rounded-lg text-sm font-bold text-gray-600 hover:bg-gray-50 transition-all" onClick={() => setIsUnifiedModalOpen(false)}>Cancel</button>
                        <button
                            className="flex-[1.5] py-2.5 rounded-lg text-sm font-bold text-white transition-all bg-blue-600 hover:bg-blue-700"
                            onClick={() => {
                                handleAddPayment({
                                    feeType: document.getElementById('u-feeType').value,
                                    semester: document.getElementById('u-semester').value,
                                    amount: parseFloat(document.getElementById('u-amount').value),
                                    date: document.getElementById('u-date').value,
                                    mode: document.getElementById('u-mode').value,
                                    note: document.getElementById('u-note').value
                                });
                            }}
                        >
                            Record Payment
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* CONFIRMATION MODAL */}
            <Dialog open={isConfirmModalOpen} onOpenChange={setIsConfirmModalOpen}>
                <DialogContent className="bg-white rounded-2xl sm:max-w-md p-6 overflow-hidden border border-gray-100 shadow-2xl">
                    <DialogHeader>
                        <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
                            <FiCheckCircle className="w-6 h-6" />
                        </div>
                        <DialogTitle className="text-xl font-bold text-gray-900">Set this Application?</DialogTitle>
                        <p className="text-sm text-gray-500 mt-2">
                            Are you sure you want to set <span className="font-bold text-gray-900">{appToConfirm?.programSnapshot?.programName || appToConfirm?.program?.name}</span> as the active application for payments?
                        </p>
                    </DialogHeader>
                    <div className="mt-6 flex gap-3">
                        <button
                            className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-600 font-bold rounded-xl hover:bg-gray-50 transition-all"
                            onClick={() => setIsConfirmModalOpen(false)}
                        >
                            Cancel
                        </button>
                        <button
                            className="flex-[1.5] px-4 py-2.5 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all"
                            onClick={confirmApplicationSelection}
                        >
                            Yes, Set Application
                        </button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* APPROVAL MODAL */}
            <Dialog open={isApprovalModalOpen} onOpenChange={(val) => { setIsApprovalModalOpen(val); if (!val) setApprovalDecision(null); }}>
                <DialogContent className="bg-white rounded-2xl sm:max-w-xl p-0 overflow-hidden border border-gray-100 shadow-2xl flex flex-col max-h-[95vh]">
                    {selectedReceipt && (
                        <>
                            <div className="p-8 overflow-y-auto flex-1 space-y-6 custom-scrollbar">
                                {/* Top Icon & Filename Area */}
                                <div className="text-center py-4">
                                    <div className="mb-4">
                                        <img src="https://cdn-icons-png.flaticon.com/512/3308/3308395.png" alt="file" className="w-20 h-20 mx-auto" />
                                    </div>
                                    <h3 className="text-sm font-medium text-gray-400">{selectedReceipt.filename}</h3>
                                </div>

                                {/* Info Table */}
                                <div className="space-y-4 px-2 border-t border-b border-gray-50 py-6">
                                    <div className="flex justify-between items-center">
                                        <span className="text-sm text-gray-400 font-medium">Student</span>
                                        <span className="text-sm font-bold text-gray-900">{activeStudent.name}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-sm text-gray-400 font-medium">Fee Type</span>
                                        <span className="text-sm font-bold text-gray-900">{FEE_META[selectedReceipt.feeType]?.label}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-sm text-gray-400 font-medium">Semester</span>
                                        <span className="text-sm font-bold text-gray-900">{getSemesterLabel(selectedReceipt.semester)}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-sm text-gray-400 font-medium">Amount</span>
                                        <span className="text-base font-bold text-green-600 font-mono">${selectedReceipt.amount.toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-sm text-gray-400 font-medium">Payment Date</span>
                                        <span className="text-sm font-bold text-gray-900">{selectedReceipt.date}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-sm text-gray-400 font-medium">Uploaded</span>
                                        <span className="text-sm font-bold text-gray-900">{selectedReceipt.uploadedAt || selectedReceipt.date}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-sm text-gray-400 font-medium">Current Status</span>
                                        <span className={`px-3 py-1 rounded-full text-[10px] font-bold border ${selectedReceipt.status === 'approved' ? 'bg-green-50 text-green-600 border-green-100' : 'bg-orange-50 text-orange-600 border-orange-100'}`}>
                                            ● {selectedReceipt.status.toUpperCase()}
                                        </span>
                                    </div>
                                </div>

                                {/* Admin Note */}
                                <div className="space-y-3">
                                    <label className="text-sm font-bold text-gray-600">Admin Note (optional)</label>
                                    <textarea
                                        id="ap-note"
                                        className="w-full px-4 py-4 border border-gray-200 rounded-xl text-sm min-h-[120px] outline-none focus:border-blue-500 shadow-sm"
                                        placeholder="Verified via bank statement"
                                        defaultValue={selectedReceipt.adminNote}
                                    ></textarea>
                                </div>

                                {/* Decision Options Cards */}
                                <div className="grid grid-cols-2 gap-4">
                                    <button
                                        className={`group p-6 rounded-2xl border-2 transition-all flex flex-col items-center text-center ${approvalDecision === 'approve' ? 'border-green-600 bg-green-600 text-white shadow-lg shadow-green-100' : 'border-gray-100 bg-white hover:border-green-200'}`}
                                        onClick={() => setApprovalDecision('approve')}
                                    >
                                        <div className={`text-4xl mb-2 transition-transform group-hover:scale-110 ${approvalDecision === 'approve' ? 'grayscale-0' : ''}`}>✅</div>
                                        <div className={`font-bold text-base ${approvalDecision === 'approve' ? 'text-white' : 'text-gray-700'}`}>Approve</div>
                                        <div className={`text-xs mt-1 ${approvalDecision === 'approve' ? 'text-green-50' : 'text-gray-400'}`}>Record as confirmed payment</div>
                                    </button>

                                    <button
                                        className={`group p-6 rounded-2xl border-2 transition-all flex flex-col items-center text-center ${approvalDecision === 'reject' ? 'border-red-600 bg-red-600 text-white shadow-lg shadow-red-100' : 'border-gray-100 bg-white hover:border-red-200'}`}
                                        onClick={() => setApprovalDecision('reject')}
                                    >
                                        <div className={`text-4xl mb-2 transition-transform group-hover:scale-110 ${approvalDecision === 'reject' ? 'grayscale-0' : ''}`}>❌</div>
                                        <div className={`font-bold text-base ${approvalDecision === 'reject' ? 'text-white' : 'text-gray-700'}`}>Reject</div>
                                        <div className={`text-xs mt-1 ${approvalDecision === 'reject' ? 'text-red-50' : 'text-gray-400'}`}>Mark as rejected, notify agent</div>
                                    </button>
                                </div>
                            </div>

                            {/* Footer */}
                            <div className="p-6 border-t border-gray-100 bg-gray-50 flex justify-end gap-3 shrink-0">
                                <button
                                    className="px-8 py-3 bg-white border border-gray-200 rounded-xl text-sm font-bold text-gray-500 hover:bg-gray-100 transition-all"
                                    onClick={() => { setIsApprovalModalOpen(false); setApprovalDecision(null); }}
                                >
                                    Cancel
                                </button>
                                <button
                                    className={`px-8 py-3 rounded-xl text-sm font-bold text-white shadow-lg transition-all ${approvalDecision ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-100' : 'bg-gray-300 cursor-not-allowed'}`}
                                    disabled={!approvalDecision}
                                    onClick={() => handleApproval(approvalDecision, document.getElementById('ap-note').value)}
                                >
                                    Submit Decision
                                </button>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            {/* AGENT PAYOUT MODAL */}
            <Dialog open={isPayoutModalOpen} onOpenChange={setIsPayoutModalOpen}>
                <DialogContent className="bg-white rounded-xl sm:max-w-2xl p-0 overflow-hidden border border-gray-200 shadow-xl">
                    <DialogHeader className="p-6 border-b border-gray-50 bg-gray-50/50">
                        <DialogTitle className="text-xl font-bold text-gray-900 flex items-center gap-2">
                            <FiDollarSign className="text-blue-600" /> {editingPayoutId ? 'Edit Agent Payout' : 'Record Agent Payout'}
                        </DialogTitle>
                    </DialogHeader>

                    <div className="p-6 space-y-5">
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Amount to Pay</label>
                            <input
                                type="number"
                                className="w-full px-3 py-3 border border-gray-200 rounded-lg text-sm focus:border-blue-500 outline-none font-bold"
                                placeholder={`Remaining: $${finance.payoutBalance?.toLocaleString() || '0'}`}
                                value={payoutForm.amount}
                                onChange={(e) => setPayoutForm(prev => ({ ...prev, amount: e.target.value }))}
                            />
                        </div>

                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Payment Date</label>
                            <input
                                type="date"
                                className="w-full px-3 py-3 border border-gray-200 rounded-lg text-sm focus:border-blue-500 outline-none"
                                value={payoutForm.date}
                                onChange={(e) => setPayoutForm(prev => ({ ...prev, date: e.target.value }))}
                            />
                        </div>

                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Payment Mode</label>
                            <select
                                className="w-full px-3 py-3 border border-gray-200 rounded-lg text-sm focus:border-blue-500 outline-none"
                                value={payoutForm.mode}
                                onChange={(e) => setPayoutForm(prev => ({ ...prev, mode: e.target.value }))}
                            >
                                <option value="bank_transfer">Bank Transfer</option>
                                <option value="online">Online</option>
                                <option value="cash">Cash</option>
                                <option value="other">Other</option>
                            </select>
                        </div>

                        {/* Receipt Upload Field */}
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Upload Payout Receipt</label>
                            <input
                                type="file"
                                id="p-receipt-input"
                                className="hidden"
                                onChange={(e) => setPayoutReceipt(e.target.files[0])}
                            />
                            <div
                                onClick={() => document.getElementById('p-receipt-input').click()}
                                className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all group ${payoutReceipt ? 'border-green-400 bg-green-50' : 'border-gray-100 hover:border-blue-400 hover:bg-blue-50/50'}`}
                            >
                                {payoutReceipt ? (
                                    <>
                                        <FiCheckCircle className="w-8 h-8 text-green-500 mx-auto mb-2" />
                                        <p className="text-xs font-bold text-green-700">{payoutReceipt.name}</p>
                                        <p className="text-[10px] text-green-500 mt-1">File attached successfully</p>
                                    </>
                                ) : (
                                    <>
                                        <FiUploadCloud className="w-8 h-8 text-gray-300 group-hover:text-blue-500 mx-auto mb-2" />
                                        <p className="text-xs font-bold text-gray-600">Drop payout proof here or click</p>
                                        <p className="text-[10px] text-gray-400 mt-1">PDF, JPG, PNG — max 5MB</p>
                                    </>
                                )}
                            </div>
                        </div>

                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Reference / Note</label>
                            <textarea
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:border-blue-500 outline-none min-h-[80px]"
                                placeholder="E.g. Transaction ID, Bank Ref, etc."
                                value={payoutForm.note}
                                onChange={(e) => setPayoutForm(prev => ({ ...prev, note: e.target.value }))}
                            ></textarea>
                        </div>
                    </div>

                    <DialogFooter className="p-4 border-t border-gray-50 bg-gray-50 flex gap-3">
                        <button
                            className="flex-1 px-4 py-2 border border-gray-200 text-gray-500 font-bold rounded-lg text-xs hover:bg-gray-100 transition-all"
                            onClick={() => {
                                setIsPayoutModalOpen(false);
                                setEditingPayoutId(null);
                                setPayoutReceipt(null);
                            }}
                        >
                            Cancel
                        </button>
                        <button
                            className="flex-[1.5] px-4 py-2 bg-blue-600 text-white font-bold rounded-lg text-xs hover:bg-blue-700 transition-all shadow-lg shadow-blue-100"
                            onClick={async () => {
                                const amt = parseFloat(payoutForm.amount);
                                if (!amt) return error("Please enter a valid amount");
                                if (!initialStudentId) return error("Student ID not found");
                                try {
                                    const formData = new FormData();
                                    formData.append('amount', String(amt));
                                    formData.append('date', payoutForm.date || '');
                                    formData.append('mode', payoutForm.mode || 'bank_transfer');
                                    formData.append('note', payoutForm.note || '');
                                    if (payoutReceipt) formData.append('receipt', payoutReceipt);

                                    if (editingPayoutId) {
                                        await studentService.updateAgentPayout(initialStudentId, editingPayoutId, formData);
                                        success("Agent payout updated successfully");
                                    } else {
                                        await studentService.createAgentPayout(initialStudentId, formData);
                                        success("Agent payout recorded successfully");
                                    }
                                    await fetchAgentPayouts();
                                } catch (saveErr) {
                                    return error("Failed to save agent payout");
                                }

                                setPayoutForm({
                                    amount: '',
                                    date: new Date().toISOString().split('T')[0],
                                    mode: 'bank_transfer',
                                    note: ''
                                });
                                setEditingPayoutId(null);
                                setPayoutReceipt(null);
                                setIsPayoutModalOpen(false);
                            }}
                        >
                            {editingPayoutId ? 'Update Payout' : 'Confirm Payout'}
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </div>
    );
};

export default StudentPaymentManage;
