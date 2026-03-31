import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
    Edit2, Save, X, Lock, Eye, EyeOff, User, Mail, Phone, UserCircle2, Shield, CheckCircle2, XCircle, CheckCircle, Loader2
} from 'lucide-react';
import { validateCounsellorProfile } from '../../utils/validation/counsellor/counsellorValidation';
import PageHeader from '../../components/layout/PageHeader';
import counsellorService from '../../services/counsellorService';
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
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogClose,
} from '../../components/ui/dialog';
import PasswordStrengthIndicator from '../../components/ui/PasswordStrengthIndicator';
import { useToast } from '../../components/ui/toast';

const DataField = ({ label, value, name, isEditing, onChange, type = "text", icon: Icon, mono = false, options = [] }) => {
    const content = isEditing ? (
        type === 'select' ? (
            <select
                name={name}
                value={value || ''}
                onChange={(e) => onChange(name, e.target.value)}
                className="w-full bg-white border border-violet-400 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20"
            >
                <option value="">Select {label}</option>
                {options.map((opt, i) => (
                    <option key={i} value={typeof opt === 'string' ? opt : opt.value}>
                        {typeof opt === 'string' ? opt : opt.label}
                    </option>
                ))}
            </select>
        ) : type === 'textarea' ? (
            <textarea
                name={name}
                value={value || ''}
                onChange={(e) => onChange(name, e.target.value)}
                rows={4}
                className="w-full bg-white border border-violet-400 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 resize-none"
            />
        ) : (
            <input
                type={type}
                name={name}
                value={value || ''}
                onChange={(e) => onChange(name, e.target.value)}
                className="w-full bg-white border border-violet-400 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20"
            />
        )
    ) : (
        <div className={`bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 w-full flex items-center ${mono ? 'font-mono' : ''} ${type === 'textarea' ? 'min-h-20 items-start whitespace-pre-wrap' : ''}`}>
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

const SectionHeader = ({ title, icon: Icon }) => (
    <div className="bg-gray-100/50 px-4 sm:px-6 py-4 border-b border-gray-200 flex items-center justify-between">
        <h3 className="text-base sm:text-lg font-bold text-gray-900 flex items-center gap-2">
            <Icon className="text-violet-600 w-5 h-5 shrink-0" />
            {title}
        </h3>
    </div>
);

const CounsellorDetailView = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const toast = useToast();
    const { success, error: showError } = toast;
    const user = useSelector((state) => state.auth.user);
    const [counsellor, setCounsellor] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [activeSection, setActiveSection] = useState('overview');
    const [confirmAction, setConfirmAction] = useState({ type: null, isOpen: false });

    // Inline Edit State
    const [isEditing, setIsEditing] = useState(false);
    const [editData, setEditData] = useState(null);
    const [saveLoading, setSaveLoading] = useState(false);

    // Password Reset State
    const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
    const [newPassword, setNewPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [resetLoading, setResetLoading] = useState(false);

    const [countries, setCountries] = useState([]);

    const sectionRefs = {
        overview: useRef(null),
    };

    useEffect(() => {
        const fetchCountries = async () => {
            try {
                const response = await apiClient.get('/countries');
                if (response.data?.success) setCountries(response.data.data);
            } catch (error) {
                console.error("Failed to fetch countries:", error);
            }
        };
        fetchCountries();
    }, []);

    useEffect(() => {
        fetchCounsellorDetails();
    }, [id]);

    const fetchCounsellorDetails = async () => {
        try {
            setLoading(true);
            const response = await counsellorService.getCounsellorById(id);
            const counsellorData = response.data?.counsellor || response.counsellor || response.data || response;
            setCounsellor(counsellorData);
            setEditData(counsellorData);
        } catch (err) {
            console.error(err);
            setError(err.response?.data?.message || 'Failed to load counsellor details');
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
        // Using existing agent validation as it's the same structure
        const validationErrors = validateCounsellorProfile(editData);
        if (Object.keys(validationErrors).length > 0) {
            toast.error(Object.values(validationErrors)[0]);
            return;
        }

        try {
            setSaveLoading(true);
            await counsellorService.updateCounsellor(id, editData);
            setCounsellor(editData);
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
        setEditData(counsellor);
        setIsEditing(false);
    };

    const handleAction = async () => {
        try {
            if (confirmAction.type === 'approve') {
                await counsellorService.approveCounsellor(id);
                success('Counsellor approved successfully!');
                fetchCounsellorDetails();
            } else if (confirmAction.type === 'reject') {
                await counsellorService.rejectCounsellor(id);
                success('Counsellor application declined.');
                fetchCounsellorDetails();
            }
        } catch (error) {
            console.error(error);
            showError('Failed to process request');
        } finally {
            setConfirmAction({ type: null, isOpen: false, data: null });
        }
    };

    const handlePasswordReset = async () => {
        if (!newPassword || newPassword.length < 8) {
            showError('Password must be at least 8 characters long.');
            return;
        }

        setResetLoading(true);
        try {
            await counsellorService.updateCounsellor(id, { newPassword });
            success('Counsellor password reset successfully!');
            setIsPasswordModalOpen(false);
            setNewPassword('');
            setShowPassword(false);
        } catch (err) {
            console.error(err);
            showError(err.response?.data?.message || 'Failed to reset password.');
        } finally {
            setResetLoading(false);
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



    if (loading && !counsellor) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-violet-600 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-violet-600 font-semibold">Fetching Counsellor Profile...</p>
                </div>
            </div>
        );
    }

    if (error || !counsellor) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
                <div className="bg-white rounded-3xl shadow-xl p-8 max-w-md w-full text-center border border-red-50">
                    <XCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
                    <h2 className="text-2xl font-bold text-gray-900 mb-2">Detailed View Unavailable</h2>
                    <p className="text-gray-600 mb-8">{error || "We couldn't find the counsellor you're looking for."}</p>
                    <button onClick={() => navigate('/counsellors')} className="w-full py-3 bg-violet-600 text-white rounded-xl font-bold hover:bg-violet-700 transition-all">
                        Return to Counsellor List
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
            case 'active': return 'bg-violet-100 text-violet-700 border-violet-200';
            default: return 'bg-gray-100 text-gray-700 border-gray-200';
        }
    };

    return (
        <div className="p-4 sm:p-6 max-w-375 mx-auto space-y-6 pb-20">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Counsellors List', link: '/counsellors' },
                    { label: 'Counsellor Details' }
                ]}
            />

            <div className="mb-6 px-4 sm:px-6">
                <div className="flex flex-col gap-4 sm:hidden">
                    <h1 className="text-2xl font-bold text-gray-800">
                        Counsellor Details
                    </h1>

                    {(user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') && (
                        isEditing ? (
                            <div className="flex gap-2">
                                <button
                                    onClick={handleSave}
                                    disabled={saveLoading}
                                    className="w-1/2 flex justify-center items-center gap-2 px-6 py-2.5 bg-green-600 text-white rounded-xl shadow-lg shadow-green-100 hover:bg-green-700 transition-all font-bold text-sm"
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
                                    className="w-1/2 flex justify-center items-center gap-2 px-6 py-2.5 bg-white text-gray-700 rounded-xl shadow-sm border border-gray-100 hover:bg-gray-50 transition-all font-bold text-sm"
                                >
                                    <X className="w-4 h-4" />
                                    Cancel
                                </button>
                            </div>
                        ) : (
                            <button
                                onClick={() => setIsEditing(true)}
                                className="w-full flex justify-center items-center gap-2 px-6 py-2.5 bg-violet-600 text-white rounded-xl shadow-lg shadow-violet-100 hover:bg-violet-700 transition-all font-bold text-sm"
                            >
                                <Edit2 className="w-4 h-4" />
                                Edit Profile
                            </button>
                        )
                    )}
                </div>

                <div className="hidden sm:flex justify-between items-center">
                    <h1 className="text-2xl font-bold text-gray-800">
                        Counsellor Details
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
                                className="flex items-center gap-2 px-6 py-2.5 bg-violet-600 text-white rounded-xl shadow-lg shadow-violet-100 hover:bg-violet-700 transition-all font-bold text-sm"
                            >
                                <Edit2 className="w-4 h-4" />
                                Edit Profile
                            </button>
                        )
                    )}
                </div>
            </div>



            <main className="max-w-7xl mx-auto px-0 sm:px-4 py-4 sm:py-8">


                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                            <div className="h-32 bg-linear-to-br from-violet-600 to-fuchsia-700 relative overflow-hidden">
                                <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16 blur-2xl"></div>
                            </div>
                            <div className="px-4 sm:px-6 pb-6 sm:pb-8 relative text-center">
                                <div className="flex justify-center -mt-16 mb-4">
                                    <div className="p-1.5 bg-white rounded-full shadow-md">
                                        <div className="w-28 h-28 bg-violet-50 rounded-full flex items-center justify-center border-4 border-white overflow-hidden text-violet-500 relative">
                                            <UserCircle2 className="w-16 h-16" />
                                        </div>
                                    </div>
                                </div>
                                <h2 className="text-2xl font-extrabold text-gray-900 leading-tight">
                                    {counsellor.fullName || `${counsellor.firstName || ''} ${counsellor.lastName || ''}`}
                                </h2>

                                {counsellor.uniqueId && (
                                    <span className="inline-block mt-2 px-3 py-1 bg-fuchsia-100 text-fuchsia-700 text-xs font-black rounded-full border border-fuchsia-200 tracking-widest">
                                        {counsellor.uniqueId}
                                    </span>
                                )}



                                <div className="mt-8 space-y-3 text-left">
                                    {[
                                        { icon: Mail, label: 'Email', value: counsellor.email, color: 'text-violet-500', bg: 'bg-violet-50' },
                                        { icon: Phone, label: 'Phone', value: `${counsellor.countryCode || ''} ${counsellor.phone}`, color: 'text-fuchsia-500', bg: 'bg-fuchsia-50' },
                                    ].map((item, idx) => (
                                        <div key={idx} className="flex items-center gap-3 p-3 bg-gray-50/50 rounded-xl border border-gray-100">
                                            <div className={`w-8 h-8 rounded-lg ${item.bg} flex items-center justify-center ${item.color} shrink-0`}>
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


                    </div>

                    <div className="lg:col-span-8 space-y-8">
                        <div ref={sectionRefs.overview} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                            <SectionHeader title="Overview" icon={User} />

                            {(user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') && (
                                <div className="p-4 sm:p-6 border-b border-gray-100">
                                    <div className="bg-linear-to-br from-violet-50 to-fuchsia-50 border border-violet-100 rounded-2xl p-4 sm:p-6">
                                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                                            <h4 className="text-sm font-black text-gray-800 flex items-center gap-2">
                                                <Shield className="w-4 h-4 text-violet-600" />
                                                Administrative Controls
                                            </h4>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <button
                                                    onClick={() => setIsPasswordModalOpen(true)}
                                                    className="flex items-center gap-2 px-3 py-1.5 text-[11px] font-bold text-violet-600 bg-violet-50 hover:bg-violet-100 rounded-lg transition-colors border border-violet-100 uppercase tracking-wider"
                                                >
                                                    <Lock size={12} />
                                                    Change Password
                                                </button>
                                                <span className={`px-3 py-1 rounded-full text-[10px] font-black border uppercase tracking-widest ${getStatusColor(counsellor.approvalStatus || 'pending')}`}>
                                                    {counsellor.approvalStatus || 'PENDING'}
                                                </span>
                                            </div>
                                        </div>

                                        {counsellor.approvalStatus === 'pending' && (
                                            <div className="flex flex-col sm:flex-row gap-3">
                                                <button
                                                    onClick={() => setConfirmAction({ type: 'approve', isOpen: true })}
                                                    className="flex-1 px-4 py-2.5 bg-green-600 text-white rounded-xl text-sm font-bold hover:bg-green-700 shadow-sm flex items-center justify-center gap-2 transition-all"
                                                >
                                                    <CheckCircle2 className="w-4 h-4" /> Approve Counsellor
                                                </button>
                                                <button
                                                    onClick={() => setConfirmAction({ type: 'reject', isOpen: true })}
                                                    className="flex-1 px-4 py-2.5 bg-white border-2 border-red-200 text-red-600 rounded-xl text-sm font-bold hover:bg-red-50 flex items-center justify-center gap-2 transition-all"
                                                >
                                                    <XCircle className="w-4 h-4" /> Reject Application
                                                </button>
                                            </div>
                                        )}

                                        {counsellor.approvalStatus === 'approved' && (
                                            <div className="bg-white/50 rounded-xl p-4 text-center">
                                                <CheckCircle className="w-8 h-8 text-green-600 mx-auto mb-2" />
                                                <p className="text-sm font-bold text-gray-700">This counsellor has been approved and is active.</p>
                                            </div>
                                        )}

                                        {(counsellor.approvalStatus === 'rejected' || counsellor.approvalStatus === 'declined') && (
                                            <div className="bg-white/50 rounded-xl p-4 text-center">
                                                <XCircle className="w-8 h-8 text-red-600 mx-auto mb-2" />
                                                <p className="text-sm font-bold text-gray-700">This application has been rejected.</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            <div className="p-4 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                                {counsellor.uniqueId && (
                                    <div className="md:col-span-2">
                                        <DataField label="Counsellor Unique ID" value={counsellor.uniqueId} name="uniqueId" isEditing={false} onChange={() => { }} mono />
                                    </div>
                                )}
                                <DataField label="Full Name" value={editData.fullName || `${editData.firstName || ''} ${editData.lastName || ''}`.trim()} name="fullName" isEditing={isEditing} onChange={handleEditChange} />
                                <DataField label="Email" value={editData.email} name="email" isEditing={isEditing} onChange={handleEditChange} mono />
                                <div className="flex gap-2">
                                    <div className="w-1/3">
                                        <DataField 
                                            label="Code" 
                                            value={editData.countryCode} 
                                            name="countryCode" 
                                            isEditing={isEditing} 
                                            onChange={handleEditChange} 
                                            type="select"
                                            options={countries.map(c => ({ label: `+${c.phone[0]} (${c.code})`, value: `+${c.phone[0]}` }))}
                                        />
                                    </div>
                                    <div className="w-2/3">
                                        <DataField label="Phone" value={editData.phone} name="phone" isEditing={isEditing} onChange={handleEditChange} mono />
                                    </div>
                                </div>
                                <DataField label="Position" value={editData.designation} name="designation" isEditing={isEditing} onChange={handleEditChange} />
                                <DataField label="Branch" value={editData.companyName} name="companyName" isEditing={isEditing} onChange={handleEditChange} />
                            </div>
                        </div>


                    </div>
                </div>
            </main>

            <AlertDialog open={confirmAction.isOpen} onOpenChange={(open) => !open && setConfirmAction({ ...confirmAction, isOpen: false })}>
                <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-md bg-white border-none shadow-2xl rounded-3xl p-0 overflow-hidden">
                    <div className={`h-2 w-full ${confirmAction.type === 'approve' ? 'bg-green-500' : 'bg-red-500'}`} />
                    <div className="p-5 sm:p-8">
                        <AlertDialogHeader>
                            <div className="flex items-center gap-3 mb-4">
                                <div className={`p-3 rounded-2xl shrink-0 ${confirmAction.type === 'approve' ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>
                                    {confirmAction.type === 'approve' ? <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6" /> : <XCircle className="w-5 h-5 sm:w-6 sm:h-6" />}
                                </div>
                                <AlertDialogTitle className="text-xl sm:text-2xl font-black text-gray-900">
                                    {confirmAction.type === 'approve' ? 'Confirm Approval' : 'Confirm Decline'}
                                </AlertDialogTitle>
                            </div>
                            <AlertDialogDescription className="text-gray-600 text-sm leading-relaxed font-medium">
                                {confirmAction.type === 'approve'
                                    ? `Are you sure you want to approve ${counsellor.fullName || counsellor.firstName}'s application? This will grant them full access to the platform.`
                                    : `Are you sure you want to decline ${counsellor.fullName || counsellor.firstName}'s application? They will be notified of this decision.`}
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter className="mt-6 sm:mt-8 flex flex-col-reverse sm:flex-row gap-3">
                            <AlertDialogCancel className="flex-1 rounded-xl border-gray-200 text-gray-600 font-bold hover:bg-gray-50 m-0">
                                Cancel
                            </AlertDialogCancel>
                            <AlertDialogAction
                                onClick={handleAction}
                                className={`flex-1 rounded-xl text-white font-bold m-0 ${confirmAction.type === 'approve' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}`}
                            >
                                {confirmAction.type === 'approve' ? 'Approve Now' : 'Decline Now'}
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </div>
                </AlertDialogContent>
            </AlertDialog>

            {/* Admin Password Reset Modal */}
            <Dialog open={isPasswordModalOpen} onOpenChange={setIsPasswordModalOpen}>
                <DialogContent className="w-[calc(100vw-2rem)] max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Lock className="text-violet-600" size={20} />
                            Reset Password
                        </DialogTitle>
                        <DialogDescription>
                            Set a new password for {counsellor?.fullName || counsellor?.firstName}.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <label className="text-sm font-bold text-gray-700">New Password</label>
                            <div className="relative group">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-violet-500 transition-colors">
                                    <Lock size={16} />
                                </span>
                                <input
                                    type={showPassword ? "text" : "password"}
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder="Enter new password"
                                    autoComplete="new-password"
                                    className="w-full pl-12 pr-12 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 outline-none transition-all"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                                >
                                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                            <PasswordStrengthIndicator password={newPassword} />
                        </div>
                    </div>
                    <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                        <DialogClose asChild>
                            <button className="w-full sm:w-auto px-4 py-2 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors">
                                Cancel
                            </button>
                        </DialogClose>
                        <button
                            onClick={handlePasswordReset}
                            disabled={resetLoading || newPassword.length < 8}
                            className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2 bg-violet-600 hover:bg-violet-700 disabled:bg-violet-300 text-white text-sm font-black rounded-xl transition-all shadow-lg shadow-violet-200"
                        >
                            {resetLoading ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                            Update Password
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default CounsellorDetailView;
