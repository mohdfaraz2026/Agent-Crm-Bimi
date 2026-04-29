import React, { useState, useEffect, useRef } from 'react';
import { getFullUrl } from '../../utils/helpers';
import { useParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
    User, Building, Mail, Phone, Globe, MapPin,
    TrendingUp, Award, FileText, CheckCircle, XCircle, Shield,
    Clock, ExternalLink, CheckCircle2, UserCircle2, Loader2, AlertCircle, ChevronLeft,
    Edit2, Save, X, KeyRound, Eye, EyeOff, Copy, Check
} from 'lucide-react';
import { validateFullAgent } from '../../utils/validation/agent/agentEditValidation';
import PageHeader from '../../components/layout/PageHeader';
import agentService from '../../services/agentService';
import apiClient from '../../services/apiClient';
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
import { useToast } from '../../components/ui/toast';
import AgentDocumentUpload from '../../components/agents/AgentDocumentUpload';
import IssueAuthorizationModal from '../../components/agents/IssueAuthorizationModal';

const DataField = ({ label, value, name, isEditing, onChange, type = "text", icon: Icon, mono = false, options = [] }) => {
    const content = isEditing ? (
        type === 'select' ? (
            <select
                name={name}
                value={value || ''}
                onChange={(e) => onChange(name, e.target.value)}
                className="w-full bg-white border border-blue-400 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-blue-500/20"
            >
                <option value="">Select {label}</option>
                {options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
            </select>
        ) : type === 'textarea' ? (
            <textarea
                name={name}
                value={value || ''}
                onChange={(e) => onChange(name, e.target.value)}
                rows={4}
                className="w-full bg-white border border-blue-400 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-blue-500/20 resize-none"
            />
        ) : (
            <input
                type={type}
                name={name}
                value={value || ''}
                onChange={(e) => onChange(name, e.target.value)}
                className="w-full bg-white border border-blue-400 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-blue-500/20"
                placeholder={`Enter ${label}...`}
            />
        )
    ) : (
        <div className={`bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 w-full flex items-center ${mono ? 'font-mono' : ''} ${type === 'textarea' ? 'min-h-[80px] items-start whitespace-pre-wrap' : ''}`}>
            {value || <span className="text-gray-400 italic">Not Provided</span>}
        </div>
    );

    return (
        <div className="space-y-1">
            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">
                {label}
            </label>
            {content}
        </div>
    );
};

const PhoneField = ({ label, countryCodeName, phoneName, data, isEditing, onChange, countries = [] }) => {
    const countryCodeValue = data?.[countryCodeName] || '+91';
    const phoneValue = data?.[phoneName] || '';

    if (!isEditing) {
        return (
            <DataField
                label={label}
                value={`${countryCodeValue || ''} ${phoneValue || ''}`.trim()}
                name={phoneName}
                isEditing={false}
                onChange={() => { }}
                mono
            />
        );
    }

    return (
        <div className="space-y-1">
            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">
                {label}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
                <select
                    value={countryCodeValue}
                    onChange={(e) => onChange(countryCodeName, e.target.value)}
                    className="w-full sm:w-28 bg-white border border-blue-400 rounded-xl px-2 py-2.5 text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                    {countries.map((country, i) => (
                        <option key={`${country.code}-${i}`} value={`+${country.phone[0]}`}>
                            {country.code} (+{country.phone[0]})
                        </option>
                    ))}
                    {countries.length === 0 && <option value="+91">IN (+91)</option>}
                </select>
                <input
                    type="tel"
                    value={phoneValue}
                    onChange={(e) => onChange(phoneName, e.target.value.replace(/\D/g, '').slice(0, 10))}
                    className="w-full sm:flex-1 bg-white border border-blue-400 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-blue-500/20"
                    placeholder="00000 00000"
                />
            </div>
        </div>
    );
};

const SectionHeader = ({ title, icon: Icon }) => (
    <div className="bg-gray-100/50 px-4 sm:px-6 py-4 border-b border-gray-200 flex items-center justify-between">
        <h3 className="text-base sm:text-lg font-bold text-gray-900 flex items-center gap-2">
            <Icon className="text-blue-600 w-5 h-5" />
            {title}
        </h3>
    </div>
);

const normalizeDocumentKey = (value = '') =>
    String(value)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');

const getAuthorizationLetterPath = (agent) => {
    if (typeof agent?.authorizationLetterUrl === 'string' && agent.authorizationLetterUrl.trim()) {
        return agent.authorizationLetterUrl.trim();
    }

    const docs = agent?.documents;
    if (!docs) return '';

    const entries = typeof docs.get === 'function'
        ? Array.from(docs.entries())
        : Object.entries(docs || {});

    for (const [key, value] of entries) {
        if (typeof value !== 'string' || !value.trim()) continue;
        const normalizedKey = normalizeDocumentKey(key);
        if (normalizedKey === 'authorization_letter' || normalizedKey === 'authorisation_letter') {
            return value.trim();
        }
    }

    return '';
};

const AgentDetailView = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const toast = useToast();
    const { success, error: showError } = toast;
    const user = useSelector((state) => state.auth.user);
    const [agent, setAgent] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [activeSection, setActiveSection] = useState('overview');
    const [confirmAction, setConfirmAction] = useState({ type: null, isOpen: false });

    // Inline Edit State
    const [isEditing, setIsEditing] = useState(false);
    const [editData, setEditData] = useState(null);
    const [saveLoading, setSaveLoading] = useState(false);
    const [countries, setCountries] = useState([]);

    // Reset Password State
    const [showResetModal, setShowResetModal] = useState(false);
    const [showResetPassword, setShowResetPassword] = useState(false);
    const [showLinkDialog, setShowLinkDialog] = useState(false);
    const [generatedLink, setGeneratedLink] = useState('');
    const [linkCopied, setLinkCopied] = useState(false);
    const [newPassword, setNewPassword] = useState('');
    const [resetPasswordLoading, setResetPasswordLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);

    const sectionRefs = {
        overview: useRef(null),
        company: useRef(null),
        business: useRef(null),
        expertise: useRef(null),
        documents: useRef(null)
    };

    useEffect(() => {
        fetchAgentDetails();
    }, [id]);

    useEffect(() => {
        const fetchCountries = async () => {
            try {
                const response = await apiClient.get('/countries');
                if (response.data?.success) {
                    setCountries(response.data.data || []);
                }
            } catch (err) {
                console.error('Failed to fetch countries:', err);
            }
        };

        fetchCountries();
    }, []);

    const fetchAgentDetails = async () => {
        try {
            setLoading(true);
            const response = await agentService.getAgentById(id);
            const agentData = response.data?.agent || response.agent || response.data || response;
            setAgent(agentData);
            setEditData({
                ...agentData,
                countryCode: agentData.countryCode || '+91',
                alternateCountryCode: agentData.alternateCountryCode || '+91',
                alternateCountryCode2: agentData.alternateCountryCode2 || '+91'
            });
        } catch (err) {
            console.error(err);
            setError(err.response?.data?.message || 'Failed to load agent details');
        } finally {
            setLoading(false);
        }
    };

    const handleEditChange = (name, value) => {
        setEditData(prev => ({ ...prev, [name]: value }));
    };

    const handleArrayToggle = (field, value) => {
        const current = editData[field] || [];
        const updated = current.includes(value)
            ? current.filter(v => v !== value)
            : [...current, value];
        setEditData(prev => ({ ...prev, [field]: updated }));
    };

    const handleSave = async () => {
        const isPrivilegedUser = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
        const validationErrors = validateFullAgent(editData, { isAdmin: isPrivilegedUser });
        if (Object.keys(validationErrors).length > 0) {
            toast.error(Object.values(validationErrors)[0]);
            return;
        }

        try {
            setSaveLoading(true);
            await agentService.updateAgent(id, editData);
            setAgent(editData);
            setIsEditing(false);
            success('Profile updated successfully!');
        } catch (err) {
            console.error(err);
            toast.error(err.response?.data?.message || 'Failed to update profile');
        } finally {
            setSaveLoading(false);
        }
    };

    const handleCancel = () => {
        setEditData({
            ...agent,
            countryCode: agent?.countryCode || '+91',
            alternateCountryCode: agent?.alternateCountryCode || '+91',
            alternateCountryCode2: agent?.alternateCountryCode2 || '+91'
        });
        setIsEditing(false);
    };

    const handleAction = async () => {
        try {
            if (confirmAction.type === 'approve') {
                await agentService.approveAgent(id);
                success('Agent approved successfully!');
                fetchAgentDetails();
            } else if (confirmAction.type === 'reject') {
                await agentService.rejectAgent(id);
                success('Agent application declined.');
                fetchAgentDetails();
            }
        } catch (error) {
            console.error(error);
            showError('Failed to process request');
        } finally {
            setConfirmAction({ type: null, isOpen: false, data: null });
        }
    };

    const handleShareLink = async () => {
        try {
            const response = await agentService.generateResetToken(agent._id);
            const token = response.resetToken || response.data?.resetToken;
            const baseUrl = window.location.origin;
            const resetUrl = `${baseUrl}/reset-password?token=${token}&email=${encodeURIComponent(agent.email)}&role=AGENT`;
            setGeneratedLink(resetUrl);
            setShowResetModal(false);
            setShowLinkDialog(true);
        } catch (error) {
            console.error('Error generating reset link:', error);
            toast.error(error.response?.data?.message || 'Failed to generate reset link');
        }
    };

    const handleCopyLink = async () => {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(generatedLink);
            } else {
                const textArea = document.createElement("textarea");
                textArea.value = generatedLink;
                document.body.appendChild(textArea);
                textArea.select();
                document.execCommand("copy");
                document.body.removeChild(textArea);
            }
            setLinkCopied(true);
            setTimeout(() => setLinkCopied(false), 2000);
            toast.success('Link copied to clipboard!');
        } catch (err) {
            toast.error('Failed to copy link');
        }
    };

    const handleResetPassword = async () => {
        if (!newPassword.trim()) {
            toast.error('Please enter a new password');
            return;
        }

        try {
            setResetPasswordLoading(true);
            await agentService.updateAgent(id, { newPassword });
            success('Password updated successfully!');
            setShowResetPassword(false);
            setNewPassword('');
        } catch (err) {
            console.error(err);
            toast.error(err.response?.data?.message || 'Failed to update password');
        } finally {
            setResetPasswordLoading(false);
        }
    };

    const getScrollContainer = () => {
        return document.querySelector('.h-screen.overflow-y-auto') || window;
    };

    const handleScroll = () => {
        const container = getScrollContainer();
        const scrollData = container === window ? window.scrollY : container.scrollTop;
        const scrollPosition = scrollData + 200;

        for (const [section, ref] of Object.entries(sectionRefs)) {
            if (ref.current) {
                const containerRect = container === window ? { top: 0 } : container.getBoundingClientRect();
                const elementRect = ref.current.getBoundingClientRect();
                const relativeTop = elementRect.top - containerRect.top;

                if (relativeTop <= 200 && relativeTop > -ref.current.offsetHeight) {
                    setActiveSection(section);
                    break;
                }
            }
        }
    };

    useEffect(() => {
        const container = getScrollContainer();
        container.addEventListener('scroll', handleScroll);
        handleScroll();
        return () => container.removeEventListener('scroll', handleScroll);
    }, []);

    const scrollToSection = (sectionId) => {
        const element = sectionRefs[sectionId].current;
        const container = getScrollContainer();

        if (element && container) {
            const offset = 100;
            if (container !== window) {
                const containerRect = container.getBoundingClientRect();
                const elementRect = element.getBoundingClientRect();
                const targetScroll = container.scrollTop + (elementRect.top - containerRect.top) - offset;
                container.scrollTo({
                    top: targetScroll,
                    behavior: "smooth"
                });
            } else {
                const elementPosition = element.getBoundingClientRect().top;
                const offsetPosition = elementPosition + window.pageYOffset - offset;
                window.scrollTo({
                    top: offsetPosition,
                    behavior: "smooth"
                });
            }
        }
    };

    const [missingDocs, setMissingDocs] = useState([]);

    const getPhoneWithCode = (countryCode, phone) => {
        const code = String(countryCode || '').trim();
        const number = String(phone || '').trim();
        if (!code && !number) return '';
        return `${code} ${number}`.trim();
    };


    useEffect(() => {
        if (agent) {
            const requiredDocs = ['idProof', 'companyLicence', 'agentPhoto', 'companyPhoto', 'identityDocument', 'companyRegistration', 'resume'];

            const docs = agent.documents || {};
            const uploadedKeys = typeof docs.get === 'function'
                ? Array.from(docs.keys())
                : Object.keys(docs);

            const normalizeDocKey = (str) => String(str).toLowerCase().replace(/[^a-z0-9]+/g, '');
            const normalizedUploadedKeys = uploadedKeys.map(k => normalizeDocKey(k));

            const missing = requiredDocs.filter(doc => !normalizedUploadedKeys.includes(normalizeDocKey(doc)));
            setMissingDocs(missing);
        }
    }, [agent]);

    const authorizationLetterPath = getAuthorizationLetterPath(agent);
    const hasAuthorizationLetter = Boolean(authorizationLetterPath);

    if (loading && !agent) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-blue-600 font-semibold">Fetching Agent Profile...</p>
                </div>
            </div>
        );
    }

    if (error || !agent) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
                <div className="bg-white rounded-3xl shadow-xl p-8 max-w-md w-full text-center border border-red-50">
                    <XCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
                    <h2 className="text-2xl font-bold text-gray-900 mb-2">Detailed View Unavailable</h2>
                    <p className="text-gray-600 mb-8">{error || "We couldn't find the agent you're looking for."}</p>
                    <button onClick={() => navigate('/agents')} className="w-full py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all">
                        Return to Agent List
                    </button>
                </div>
            </div>
        );
    }

    const getStatusColor = (status) => {
        switch (status?.toLowerCase()) {
            case 'approved': return 'bg-green-100 text-green-700 border-green-200';
            case 'pending': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
            case 'declined': case 'rejected': return 'bg-red-100 text-red-700 border-red-200';
            case 'active': return 'bg-blue-100 text-blue-700 border-blue-200';
            default: return 'bg-gray-100 text-gray-700 border-gray-200';
        }
    };



    return (
        <div className="p-4 sm:p-6 max-w-[1500px] mx-auto space-y-6 pb-20">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Agents List', link: '/agents' },
                    { label: 'Agent Details' }
                ]}
            />

            <div className="mb-6 px-4 sm:px-6">

                {/* Mobile Layout */}
                <div className="flex flex-col gap-4 sm:hidden">
                    <h1 className="text-2xl font-bold text-gray-800">
                        Agent Details
                    </h1>

                    {(user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') && (
                        isEditing ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <button
                                    onClick={handleSave}
                                    disabled={saveLoading}
                                    className="w-full flex justify-center items-center gap-2 px-6 py-2.5 bg-green-600 text-white rounded-xl shadow-lg shadow-green-100 hover:bg-green-700 transition-all font-bold text-sm"
                                >
                                    {saveLoading ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Save className="w-4 h-4" />
                                    )}
                                    Save
                                </button>

                                <button
                                    onClick={handleCancel}
                                    className="w-full flex justify-center items-center gap-2 px-6 py-2.5 bg-white text-gray-700 rounded-xl shadow-sm border border-gray-100 hover:bg-gray-50 transition-all font-bold text-sm"
                                >
                                    <X className="w-4 h-4" />
                                    Cancel
                                </button>
                            </div>
                        ) : (
                            <button
                                onClick={() => setIsEditing(true)}
                                className="w-full flex justify-center items-center gap-2 px-6 py-2.5 bg-blue-600 text-white rounded-xl shadow-lg shadow-blue-100 hover:bg-blue-700 transition-all font-bold text-sm"
                            >
                                <Edit2 className="w-4 h-4" />
                                Edit Profile
                            </button>
                        )
                    )}
                </div>

                {/* Desktop Layout */}
                <div className="hidden sm:flex justify-between items-center">
                    <h1 className="text-2xl font-bold text-gray-800">
                        Agent Details
                    </h1>

                    {(user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') && (
                        isEditing ? (
                            <div className="flex gap-2">
                                <button
                                    onClick={handleSave}
                                    disabled={saveLoading}
                                    className="flex items-center gap-2 px-6 py-2.5 bg-green-600 text-white rounded-xl shadow-lg shadow-green-100 hover:bg-green-700 transition-all font-bold text-sm"
                                >
                                    {saveLoading ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Save className="w-4 h-4" />
                                    )}
                                    Save
                                </button>

                                <button
                                    onClick={handleCancel}
                                    className="flex items-center gap-2 px-6 py-2.5 bg-white text-gray-700 rounded-xl shadow-sm border border-gray-100 hover:bg-gray-50 transition-all font-bold text-sm"
                                >
                                    <X className="w-4 h-4" />
                                    Cancel
                                </button>
                            </div>
                        ) : (
                            <button
                                onClick={() => setIsEditing(true)}
                                className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 text-white rounded-xl shadow-lg shadow-blue-100 hover:bg-blue-700 transition-all font-bold text-sm"
                            >
                                <Edit2 className="w-4 h-4" />
                                Edit Profile
                            </button>
                        )
                    )}
                </div>

            </div>

            {/* Mobile Back Button (only visible on smallest screens) */}
            {/* <div className="sm:hidden px-4 mb-4">
                <button
                    onClick={() => navigate('/agents')}
                    className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-white text-gray-700 rounded-xl shadow-sm border border-gray-100 hover:bg-gray-50 transition-all font-bold text-sm"
                >
                    <ChevronLeft className="w-4 h-4" />
                    Back to List
                </button>
            </div> */}

            {/* Sticky Navigation */}
            <div className="px-0 sm:px-6">
                <div className="bg-white/90 p-1.5 rounded-2xl border border-gray-200 shadow-xl shadow-gray-200/50 max-w-4xl mx-auto flex overflow-x-auto no-scrollbar gap-1 custom-scrollbar">
                    {[
                        { id: 'overview', label: 'Overview' },
                        { id: 'company', label: 'Company' },
                        { id: 'business', label: 'Metrics' },
                        { id: 'expertise', label: 'Expertise' },
                        { id: 'documents', label: 'Documents' },
                    ].map((item) => (
                        <button
                            key={item.id}
                            onClick={() => scrollToSection(item.id)}
                            className={`whitespace-nowrap min-w-max sm:flex-1 px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-black transition-all ${activeSection === item.id
                                ? 'bg-blue-600 text-white shadow-lg shadow-blue-100 sm:scale-105'
                                : 'text-gray-500 hover:bg-blue-50 hover:text-blue-600'
                                }`}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
            </div>

            <main className="max-w-7xl mx-auto px-0 sm:px-4 py-6 sm:py-8">
                {missingDocs.length > 0 && (
                    <div className="mb-8 bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start gap-4 shadow-sm animate-in fade-in slide-in-from-top-4 duration-500">
                        <div className="p-2 bg-amber-100 rounded-full text-amber-600 shrink-0">
                            <AlertCircle className="w-6 h-6" />
                        </div>
                        <div>
                            <h4 className="text-lg font-bold text-amber-900 mb-1">Action Required: Missing Documents</h4>
                            <p className="text-sm text-amber-700 mb-2">The following documents are missing for this agent. Please upload them to complete the profile.</p>
                            <div className="flex flex-wrap gap-2">
                                {missingDocs.map(doc => (
                                    <span key={doc} className="px-2 py-1 bg-amber-100 text-amber-800 text-xs font-bold rounded-md border border-amber-200 capitalize">
                                        {doc.replace(/([A-Z])/g, ' $1').trim()}
                                    </span>
                                ))}
                            </div>
                            <button
                                onClick={() => scrollToSection('documents')}
                                className="mt-3 text-sm font-bold text-amber-800 hover:text-amber-900 underline decoration-2 underline-offset-2"
                            >
                                Go to Documents Section &rarr;
                            </button>
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* Left Profile Card */}
                    <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                            <div className="h-32 bg-gradient-to-br from-blue-600 to-indigo-700 relative overflow-hidden">
                                <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16 blur-2xl"></div>
                            </div>
                            <div className="px-4 sm:px-6 pb-6 sm:pb-8 relative text-center">
                                <div className="flex justify-center -mt-16 mb-4">
                                    <div className="p-1.5 bg-white rounded-full shadow-md">
                                        <div className="w-28 h-28 bg-blue-50 rounded-full flex items-center justify-center border-4 border-white overflow-hidden text-blue-500 relative">
                                            {(() => {
                                                const docs = agent.documents || {};
                                                // Find any key that includes 'photo'
                                                const photoKey = Object.keys(docs).find(k => k.toLowerCase().includes('photo') && docs[k]);
                                                const url = photoKey ? docs[photoKey] : null;

                                                if (url) {
                                                    return (
                                                        <img
                                                            src={getFullUrl(url)}
                                                            alt="Profile"
                                                            crossOrigin="anonymous"
                                                            className="w-full h-full object-cover"
                                                            onError={(e) => {
                                                                e.target.style.display = 'none';
                                                                e.target.nextSibling.style.display = 'flex';
                                                            }}
                                                        />
                                                    );
                                                }
                                                return <UserCircle2 className="w-16 h-16" />;
                                            })()}
                                            {/* Fallback for image errors */}
                                            <div className="hidden absolute inset-0 items-center justify-center bg-blue-50">
                                                <UserCircle2 className="w-16 h-16" />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <h2 className="text-2xl font-extrabold text-gray-900 leading-tight">
                                    {agent.firstName} {agent.lastName}
                                </h2>
                                <p className="text-blue-600 font-bold text-xs uppercase tracking-widest mt-1">{agent.designation || 'Partner Agent'}</p>
                                {agent.uniqueId && (
                                    <span className="inline-block mt-2 px-3 py-1 bg-indigo-100 text-indigo-700 text-xs font-black rounded-full border border-indigo-200 tracking-widest">
                                        {agent.uniqueId}
                                    </span>
                                )}

                                <div className="grid grid-cols-2 gap-3 mt-8">
                                    <div className="bg-gray-50 p-3 rounded-2xl border border-gray-100">
                                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Students</p>
                                        <p className="text-xl font-black text-blue-600">{agent.stats?.totalStudents || 0}</p>
                                    </div>
                                    <div className="bg-gray-50 p-3 rounded-2xl border border-gray-100">
                                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Applications</p>
                                        <p className="text-xl font-black text-indigo-600">{agent.stats?.totalApplications || 0}</p>
                                    </div>
                                </div>

                                <div className="mt-8 space-y-3 text-left">
                                    {[
                                        { icon: Mail, label: 'Email', value: agent.email, color: 'text-blue-500', bg: 'bg-blue-50' },
                                        { icon: Phone, label: 'Phone', value: getPhoneWithCode(agent.countryCode, agent.phone), color: 'text-indigo-500', bg: 'bg-indigo-50' },
                                        { icon: MapPin, label: 'Location', value: `${agent.city}, ${agent.country}`, color: 'text-emerald-500', bg: 'bg-emerald-50' },
                                    ].map((item, idx) => (
                                        <div key={idx} className="flex items-center gap-3 p-3 bg-gray-50/50 rounded-xl border border-gray-100">
                                            <div className={`w-8 h-8 rounded-lg ${item.bg} flex items-center justify-center ${item.color}`}>
                                                <item.icon className="w-4 h-4" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{item.label}</p>
                                                <p className="text-xs font-bold text-gray-700 truncate">{item.value || 'N/A'}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Tech/Security Insight */}
                        <div className="bg-white rounded-3xl p-4 sm:p-6 shadow-sm border border-gray-200">
                            <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                                <Shield className="w-4 h-4 text-blue-600" /> Security Info
                            </h4>
                            <div className="space-y-4">
                                <div className="flex justify-between items-center text-xs">
                                    <span className="text-gray-500 font-bold uppercase tracking-tight">Origin IP</span>
                                    <span className="font-mono text-gray-900 font-bold">{agent.ipAddress || 'Unknown'}</span>
                                </div>
                                <div className="flex justify-between items-center text-xs">
                                    <span className="text-gray-500 font-bold uppercase tracking-tight">System/OS</span>
                                    <span className="text-gray-900 font-bold">{agent.os || 'Unknown'}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Content */}
                    <div className="lg:col-span-8 space-y-8">
                        {/* Section: Overview */}
                        <div ref={sectionRefs.overview} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                            <SectionHeader title="Overview" icon={User} />

                            {/* Admin Controls Card */}
                            {(user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') && (
                                <div className="p-4 sm:p-6 border-b border-gray-100">
                                    <div className="bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-100 rounded-2xl p-4 sm:p-6">
                                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
                                            <h4 className="text-sm font-black text-gray-800 flex items-center gap-2">
                                                <Shield className="w-4 h-4 text-blue-600" />
                                                Administrative Controls
                                            </h4>
                                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                                <button
                                                    onClick={() => setShowResetModal(true)}
                                                    className={`w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-sm ${showResetPassword
                                                            ? 'bg-red-50 text-red-600 border border-red-100 hover:bg-red-100'
                                                            : 'bg-blue-600 text-white hover:bg-blue-700 shadow-blue-100 active:scale-95'
                                                        }`}
                                                >
                                                    <KeyRound className="w-4 h-4" />
                                                    {showResetPassword ? 'Cancel Reset' : 'Reset Password'}
                                                </button>
                                                <span className={`w-full sm:w-auto px-4 py-2 rounded-xl text-[10px] font-black border uppercase tracking-widest flex items-center justify-center whitespace-nowrap ${getStatusColor(agent.approvalStatus || 'pending')}`}>
                                                    {agent.approvalStatus || 'PENDING'}
                                                </span>
                                            </div>
                                        </div>

                                        {showResetPassword && (
                                            <div className="mb-6 p-4 bg-white rounded-xl border border-blue-100 shadow-sm animate-in fade-in slide-in-from-top-2 duration-300">
                                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 block ml-1">
                                                    New Password
                                                </label>
                                                <div className="flex flex-col sm:flex-row gap-3">
                                                    <div className="relative flex-1">
                                                        <input
                                                            type={showPassword ? "text" : "password"}
                                                            value={newPassword}
                                                            onChange={(e) => setNewPassword(e.target.value)}
                                                            autoComplete="new-password"
                                                            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-blue-500/20 pr-10"
                                                            placeholder="Enter new password..."
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => setShowPassword(!showPassword)}
                                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                                                        >
                                                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                                        </button>
                                                    </div>
                                                    <button
                                                        onClick={handleResetPassword}
                                                        disabled={resetPasswordLoading}
                                                        className="px-6 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 shadow-lg shadow-blue-100 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                                                    >
                                                        {resetPasswordLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                                                        Update Password
                                                    </button>
                                                </div>
                                            </div>
                                        )}

                                        {agent.approvalStatus === 'pending' && (
                                            <div className="flex flex-col sm:flex-row gap-3">
                                                <button
                                                    onClick={() => setConfirmAction({ type: 'approve', isOpen: true })}
                                                    className="flex-1 px-4 py-2.5 bg-green-600 text-white rounded-xl text-sm font-bold hover:bg-green-700 shadow-sm flex items-center justify-center gap-2 transition-all"
                                                >
                                                    <CheckCircle2 className="w-4 h-4" /> Approve Agent
                                                </button>
                                                <button
                                                    onClick={() => setConfirmAction({ type: 'reject', isOpen: true })}
                                                    className="flex-1 px-4 py-2.5 bg-white border-2 border-red-200 text-red-600 rounded-xl text-sm font-bold hover:bg-red-50 flex items-center justify-center gap-2 transition-all"
                                                >
                                                    <XCircle className="w-4 h-4" /> Reject Application
                                                </button>
                                            </div>
                                        )}

                                        {agent.approvalStatus === 'approved' && (
                                            <div className="bg-white/50 rounded-xl p-4 text-center">
                                                <CheckCircle className="w-8 h-8 text-green-600 mx-auto mb-2" />
                                                <p className="text-sm font-bold text-gray-700">This agent has been approved and is active.</p>
                                            </div>
                                        )}

                                        {(agent.approvalStatus === 'rejected' || agent.approvalStatus === 'declined') && (
                                            <div className="bg-white/50 rounded-xl p-4 text-center">
                                                <XCircle className="w-8 h-8 text-red-600 mx-auto mb-2" />
                                                <p className="text-sm font-bold text-gray-700">This application has been rejected.</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            <div className="p-4 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                                {agent.uniqueId && (
                                    <div className="md:col-span-2">
                                        <DataField label="Agent Unique ID" value={agent.uniqueId} name="uniqueId" isEditing={false} onChange={() => { }} mono />
                                    </div>
                                )}
                                <div className="md:col-span-2 space-y-1">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">
                                        Authorization Letter
                                    </label>
                                    {hasAuthorizationLetter ? (
                                        <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 w-full flex items-center justify-between gap-3 min-h-[46px]">
                                            <span className="px-3 py-1 inline-flex text-xs leading-5 font-bold rounded-full border bg-blue-50 text-blue-700 border-blue-100">
                                                Issued
                                            </span>
                                            <a
                                                href={getFullUrl(authorizationLetterPath)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors"
                                            >
                                                View Letter <ExternalLink className="w-3.5 h-3.5" />
                                            </a>
                                        </div>
                                    ) : (
                                        (user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') && (
                                            <div className="bg-gray-50 border border-gray-200 rounded-xl flex flex-col sm:flex-row sm:items-stretch justify-between w-full sm:min-h-[46px] overflow-hidden">
                                                <div className="px-4 py-3 sm:py-2.5 flex items-center">
                                                    <span className="px-3 py-1 inline-flex text-xs leading-5 font-bold rounded-full border bg-gray-50 text-gray-500 border-gray-100 italic">
                                                        Not Issued
                                                    </span>
                                                </div>
                                                <button
                                                    onClick={() => setIsIssueModalOpen(true)}
                                                    className="px-6 py-3 sm:py-0 bg-blue-600 text-white hover:bg-blue-700 transition-all flex items-center justify-center gap-2 group border-t sm:border-t-0 sm:border-l border-blue-700"
                                                >
                                                    <Shield className="w-4 h-4 text-blue-100 group-hover:scale-110 transition-transform" />
                                                    <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-widest text-center">Issue Authorization Letter</span>
                                                </button>
                                            </div>
                                        )
                                    )}
                                </div>
                                <DataField label="First Name" value={editData.firstName} name="firstName" isEditing={isEditing} onChange={handleEditChange} />
                                <DataField label="Last Name" value={editData.lastName} name="lastName" isEditing={isEditing} onChange={handleEditChange} />
                                <DataField label="Email 1" value={editData.email} name="email" isEditing={isEditing} onChange={handleEditChange} mono />
                                <DataField label="Email 2" value={editData.email2} name="email2" isEditing={isEditing} onChange={handleEditChange} mono />
                                <DataField label="Email 3" value={editData.email3} name="email3" isEditing={isEditing} onChange={handleEditChange} mono />
                                <PhoneField label="Phone Number 1" countryCodeName="countryCode" phoneName="phone" data={editData} isEditing={isEditing} onChange={handleEditChange} countries={countries} />
                                <PhoneField label="Phone Number 2" countryCodeName="alternateCountryCode" phoneName="alternatePhone" data={editData} isEditing={isEditing} onChange={handleEditChange} countries={countries} />
                                <PhoneField label="Phone Number 3" countryCodeName="alternateCountryCode2" phoneName="alternatePhone2" data={editData} isEditing={isEditing} onChange={handleEditChange} countries={countries} />
                                <DataField label="Job Designation" value={editData.designation} name="designation" isEditing={isEditing} onChange={handleEditChange} />
                                <DataField
                                    label="Exp. Level"
                                    value={editData.experience}
                                    name="experience"
                                    isEditing={isEditing}
                                    onChange={handleEditChange}
                                    type="select"
                                    options={['1-2 years', '3-5 years', '6-10 years', '11-15 years', '15+ years']}
                                />
                            </div>
                        </div>

                        {/* Section: Company */}
                        <div ref={sectionRefs.company} className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
                            <SectionHeader title="Corporation Profile" icon={Building} />
                            <div className="p-4 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                                <div className="md:col-span-2">
                                    <DataField label="Company Name" value={editData.companyName} name="companyName" isEditing={isEditing} onChange={handleEditChange} />
                                </div>
                                <DataField
                                    label="Business Type"
                                    value={editData.companyType}
                                    name="companyType"
                                    isEditing={isEditing}
                                    onChange={handleEditChange}
                                    type="select"
                                    options={['Private Limited', 'Public Limited', 'Partnership', 'Proprietorship', 'LLP', 'NGO / Trust']}
                                />
                                <DataField label="Registration No." value={editData.registrationNumber} name="registrationNumber" isEditing={isEditing} onChange={handleEditChange} mono />
                                <DataField label="Founding Year" value={editData.establishedYear} name="establishedYear" isEditing={isEditing} onChange={handleEditChange} type="number" />
                                <DataField label="Website"
                                    value={isEditing ? editData.website : (agent.website ? <a href={agent.website} target="_blank" className="text-blue-600 font-bold flex items-center gap-1">{agent.website} <ExternalLink className="w-3 h-3" /></a> : 'N/A')}
                                    name="website" isEditing={isEditing} onChange={handleEditChange} />
                                <div className="md:col-span-2">
                                    <DataField label="Full Address" value={editData.address} name="address" isEditing={isEditing} onChange={handleEditChange} type="textarea" />
                                </div>
                                <DataField label="City" value={editData.city} name="city" isEditing={isEditing} onChange={handleEditChange} />
                                <DataField label="State" value={editData.state} name="state" isEditing={isEditing} onChange={handleEditChange} />
                                <DataField label="Postal Code" value={editData.pincode} name="pincode" isEditing={isEditing} onChange={handleEditChange} mono />
                                <DataField
                                    label="Country"
                                    value={editData.country}
                                    name="country"
                                    isEditing={isEditing}
                                    onChange={handleEditChange}
                                    type="select"
                                    options={countries.map(c => c.name)}
                                />
                                <DataField label="Latitude" value={editData.latitude} name="latitude" isEditing={isEditing} onChange={handleEditChange} />
                                <DataField label="Longitude" value={editData.longitude} name="longitude" isEditing={isEditing} onChange={handleEditChange} />
                            </div>
                        </div>

                        {/* Section: Business Logic */}
                        <div ref={sectionRefs.business} className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
                            <SectionHeader title="Commercial Logic" icon={TrendingUp} />
                            <div className="p-4 sm:p-8">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 mb-6 sm:mb-8">
                                    <div className="bg-blue-50 p-4 rounded-2xl border border-blue-100">
                                        <p className="text-[10px] font-black text-blue-500 uppercase tracking-widest mb-1">Company Size</p>
                                        {isEditing ? (
                                            <select
                                                value={editData.teamSize || ''}
                                                onChange={(e) => handleEditChange('teamSize', e.target.value)}
                                                className="w-full bg-white border border-blue-400 rounded-xl px-4 py-2 text-sm font-bold text-gray-900 outline-none"
                                            >
                                                <option value="">Select size</option>
                                                {['1-5 members', '6-10 members', '11-25 members', '26-50 members', '50+ members'].map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                            </select>
                                        ) : (
                                            <p className="text-lg font-black text-blue-800">{agent.teamSize || 'N/A'}</p>
                                        )}
                                    </div>
                                    <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-100">
                                        <p className="text-[10px] font-black text-emerald-500 uppercase tracking-widest mb-1">Annual Revenue</p>
                                        {isEditing ? (
                                            <select
                                                value={editData.annualRevenue || ''}
                                                onChange={(e) => handleEditChange('annualRevenue', e.target.value)}
                                                className="w-full bg-white border border-emerald-400 rounded-xl px-4 py-2 text-sm font-bold text-gray-900 outline-none"
                                            >
                                                <option value="">Select range</option>
                                                {['Under 10 Lakhs', '10-25 Lakhs', '25-50 Lakhs', '50 Lakhs - 1 Crore', '1-5 Crores', '5+ Crores'].map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                            </select>
                                        ) : (
                                            <p className="text-lg font-black text-emerald-800">{agent.annualRevenue || 'N/A'}</p>
                                        )}
                                    </div>
                                    <div className="bg-indigo-50 p-4 rounded-2xl border border-indigo-100">
                                        <p className="text-[10px] font-black text-indigo-500 uppercase tracking-widest mb-1">Partner Type</p>
                                        {isEditing ? (
                                            <select
                                                value={editData.partnershipType || ''}
                                                onChange={(e) => handleEditChange('partnershipType', e.target.value)}
                                                className="w-full bg-white border border-indigo-400 rounded-xl px-4 py-2 text-sm font-bold text-gray-900 outline-none"
                                            >
                                                <option value="">Select type</option>
                                                {['Authorized Representative', 'Regional Partner', 'Referral Partner', 'Franchise Partner'].map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                            </select>
                                        ) : (
                                            <p className="text-lg font-black text-indigo-800 capitalize">{agent.partnershipType || 'Regular'}</p>
                                        )}
                                    </div>
                                </div>
                                <div className="space-y-6">
                                    <DataField
                                        label="Expected Flow"
                                        value={editData.expectedStudents}
                                        name="expectedStudents"
                                        isEditing={isEditing}
                                        onChange={handleEditChange}
                                        type="select"
                                        options={['10-25', '26-50', '51-100', '100+']}
                                    />
                                    <DataField
                                        label="Marketing Budget"
                                        value={editData.marketingBudget}
                                        name="marketingBudget"
                                        isEditing={isEditing}
                                        onChange={handleEditChange}
                                        type="select"
                                        options={['Under 1 Lakh', '1-5 Lakhs', '5-10 Lakhs', '10+ Lakhs']}
                                    />
                                    <div className="p-4 bg-amber-50/50 rounded-2xl border border-amber-100">
                                        <label className="text-[10px] font-black text-amber-500 uppercase tracking-widest mb-2 block">The Pitch / Proposal</label>
                                        {isEditing ? (
                                            <textarea
                                                value={editData.whyPartner || ''}
                                                onChange={(e) => handleEditChange('whyPartner', e.target.value)}
                                                rows={4}
                                                className="w-full bg-white border border-amber-400 rounded-xl px-4 py-2 text-sm font-bold text-gray-900 outline-none"
                                            />
                                        ) : (
                                            <p className="text-sm text-gray-700 italic">"{agent.whyPartner || 'No statement provided.'}"</p>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Section: Expertise */}
                        <div ref={sectionRefs.expertise} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                            <SectionHeader title="Expertise Areas" icon={Award} />
                            <div className="p-4 sm:p-8 space-y-6 sm:space-y-8">
                                <div>
                                    <label className="text-[10px] uppercase font-black text-gray-400 tracking-widest mb-3 block">Specializations</label>
                                    <div className="flex flex-wrap gap-2">
                                        {isEditing ? (
                                            ['MBBS Admissions', 'Medical Counseling', 'Visa Assistance', 'International Admissions', 'Student Support', 'Career Guidance', 'NEET Coaching', 'Abroad Studies', 'Scholarship Guidance', 'University Partnerships', 'Student Mentoring', 'Documentation', 'Pre-departure Support'].map(opt => (
                                                <button
                                                    key={opt}
                                                    onClick={() => handleArrayToggle('specialization', opt)}
                                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${editData.specialization?.includes(opt)
                                                        ? 'bg-blue-600 text-white border-blue-600 shadow-md scale-105'
                                                        : 'bg-white text-gray-500 border-gray-200 hover:border-blue-200 hover:text-blue-600'
                                                        }`}
                                                >
                                                    {opt}
                                                </button>
                                            ))
                                        ) : (
                                            agent.specialization?.map((spec, i) => (
                                                <span key={i} className="px-3 py-1.5 bg-blue-50 text-blue-700 text-xs font-bold rounded-xl border border-blue-100">
                                                    {spec}
                                                </span>
                                            )) || <span className="text-gray-400 italic text-sm">None listed</span>
                                        )}
                                    </div>
                                </div>
                                <div>
                                    <label className="text-[10px] uppercase font-black text-gray-400 tracking-widest mb-3 block">Services Offered</label>
                                    <div className="flex flex-wrap gap-2">
                                        {isEditing ? (
                                            ['Admission Counseling', 'Visa Processing', 'Accommodation Assistance', 'Travel Arrangements', 'Document Verification', 'Scholarship Guidance', 'Career Counseling', 'Test Preparation', 'University Selection', 'Application Processing', 'Financial Planning', 'Post-arrival Support'].map(opt => (
                                                <button
                                                    key={opt}
                                                    onClick={() => handleArrayToggle('servicesOffered', opt)}
                                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${editData.servicesOffered?.includes(opt)
                                                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-md scale-105'
                                                        : 'bg-white text-gray-500 border-gray-200 hover:border-emerald-200 hover:text-emerald-600'
                                                        }`}
                                                >
                                                    {opt}
                                                </button>
                                            ))
                                        ) : (
                                            agent.servicesOffered?.map((serv, i) => (
                                                <span key={i} className="px-3 py-1.5 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-xl border border-emerald-100">
                                                    {serv}
                                                </span>
                                            )) || <span className="text-gray-400 italic text-sm">None listed</span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>



                        {/* Section: Documents */}
                        <div ref={sectionRefs.documents} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                            <SectionHeader title="Documents" icon={FileText} />
                            <div className="p-4 sm:p-8">
                                <AgentDocumentUpload
                                    agent={agent}
                                    onUploadSuccess={() => fetchAgentDetails()}
                                    isAdmin={true}
                                    showManualAuth={true}
                                />
                            </div>
                        </div>

                        {/* Footer Tracking */}
                        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 p-4 sm:p-6 bg-white rounded-3xl border border-gray-100 text-gray-400 text-[10px] font-black tracking-widest uppercase">
                            <div className="flex flex-wrap gap-6">
                                <span className="flex items-center gap-2"><Clock className="w-3.5 h-3.5 opacity-50" /> Joined {new Date(agent.createdAt).toLocaleDateString()}</span>
                                {agent.lastLogin && <span className="flex items-center gap-2"><CheckCircle className="w-3.5 h-3.5 opacity-50" /> Last Active {new Date(agent.lastLogin).toLocaleDateString()}</span>}
                            </div>
                            {agent.approvedBy && (
                                <div className="mt-2 md:mt-0 px-4 py-1.5 bg-blue-50 text-blue-600 rounded-full">
                                    Verified by {agent.approvedBy?.name || 'Administrator'}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </main>

            {/* Alert Dialog */}
            <AlertDialog open={confirmAction.isOpen} onOpenChange={(isOpen) => setConfirmAction(prev => ({ ...prev, isOpen }))}>
                <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-lg rounded-3xl p-5 sm:p-8 border-none shadow-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-2xl font-black text-gray-900 mb-2">
                            {confirmAction.type === 'approve' || confirmAction.type === 'reject' ? 'Final Confirmation' : 'Confirm Action'}
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-gray-600">
                            {confirmAction.type === 'approve'
                                ? "You're about to approve this agent. An official welcome email with login credentials will be sent."
                                : confirmAction.type === 'reject'
                                    ? "Are you certain you want to reject this partnership?"
                                    : "Are you sure you want to proceed?"}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-8 gap-3 sm:gap-4 flex-col-reverse sm:flex-row">
                        <AlertDialogCancel className="w-full sm:w-auto rounded-xl border-2 border-gray-100 font-bold px-6 h-12">Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleAction}
                            className={`rounded-xl font-black text-white px-8 h-12 shadow-lg ${confirmAction.type === 'approve'
                                ? "bg-green-600 hover:bg-green-700 shadow-green-100"
                                : "bg-red-600 hover:bg-red-700 shadow-red-100"
                                }`}
                        >
                            {confirmAction.type === 'approve'
                                ? 'Confirm Approval'
                                : confirmAction.type === 'reject'
                                    ? 'Confirm Rejection'
                                    : 'Confirm'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Reset Password Options Modal */}
            <AlertDialog open={showResetModal} onOpenChange={setShowResetModal}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl font-bold">Reset Password</AlertDialogTitle>
                        <AlertDialogDescription>
                            Choose how you would like to reset the password for {agent.firstName} {agent.lastName}.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2 sm:gap-0">
                        <AlertDialogCancel className="rounded-xl border-gray-200 font-bold px-6">Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleShareLink}
                            className="bg-indigo-600 hover:bg-indigo-700 rounded-xl font-bold px-6"
                        >
                            Share Link
                        </AlertDialogAction>
                        <AlertDialogAction
                            onClick={() => {
                                setShowResetModal(false);
                                setShowResetPassword(true);
                            }}
                            className="bg-green-600 hover:bg-green-700 rounded-xl font-bold px-6 cursor-pointer"
                        >
                            Reset Manually
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Share Link Display Modal */}
            <AlertDialog open={showLinkDialog} onOpenChange={setShowLinkDialog}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl font-bold text-gray-900">Share Reset Link</AlertDialogTitle>
                        <AlertDialogDescription className="text-gray-500 font-medium">
                            Share this link with <strong className="text-gray-900">{agent.firstName}</strong> so they can reset their password.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="my-6 p-4 bg-gray-50 rounded-2xl border border-gray-200 shadow-inner">
                        <textarea
                            readOnly
                            value={generatedLink}
                            className="w-full text-[13px] text-gray-600 font-mono bg-transparent resize-none outline-none min-h-[80px]"
                            onClick={(e) => e.target.select()}
                        />
                    </div>
                    <AlertDialogFooter className="gap-3 sm:gap-2">
                        <AlertDialogCancel className="rounded-xl border-gray-200 font-bold px-6">Close</AlertDialogCancel>
                        <button
                            onClick={handleCopyLink}
                            className="inline-flex h-10 items-center justify-center rounded-xl bg-indigo-600 px-6 text-sm font-bold text-white hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100"
                        >
                            {linkCopied ? (
                                <>
                                    <Check size={18} className="mr-2" />
                                    Copied!
                                </>
                            ) : (
                                <>
                                    <Copy size={18} className="mr-2" />
                                    Copy Link
                                </>
                            )}
                        </button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <IssueAuthorizationModal
                agent={agent}
                isOpen={isIssueModalOpen}
                onClose={() => setIsIssueModalOpen(false)}
                onSuccess={() => fetchAgentDetails()}
            />
        </div>
    );
};

export default AgentDetailView;
