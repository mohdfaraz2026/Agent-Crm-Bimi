import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
    User, UserCircle2, Home, ChevronLeft, Mail, Calendar,
    Briefcase, Phone, MapPin, Building, Shield, Globe,
    Users, TrendingUp, Award, FileText, CheckCircle2,
    XCircle, Clock, Save, Edit2, X, Upload, ExternalLink, AlertCircle
} from 'lucide-react';
import { ROLES } from '../../utils/constants';
import apiClient from '../../services/apiClient';
import counsellorService from '../../services/counsellorService';
import { useToast } from '../../components/ui/toast';
import CounsellorDocumentUpload from '../../components/counsellors/CounsellorDocumentUpload';

const DataField = ({ label, value, isEditing, onChange, type = "text", placeholder, options, icon: Icon, mono = false, disabled = false, maxHint, validationType = "none" }) => {
    const handleInputChange = (e) => {
        let newVal = e.target.value;

        if (validationType === "alpha") {
            newVal = newVal.replace(/[^a-zA-Z\s]/g, "");
        } else if (validationType === "number") {
            newVal = newVal.replace(/[^0-9]/g, "");
        }

        onChange(newVal);
    };

    return (
        <div className="space-y-1">
            <label className="text-xs font-semibold text-gray-700 ml-1">
                {label}
            </label>
            {isEditing && !disabled ? (
                options ? (
                    <select
                        value={value || ''}
                        onChange={(e) => onChange(e.target.value)}
                        className="w-full bg-white border border-gray-300 rounded-md px-3 py-2 text-sm text-gray-900 focus:border-violet-500 focus:ring-1 focus:ring-violet-500 outline-none transition-colors"
                    >
                        <option value="">Select {label}</option>
                        {options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                ) : type === 'textarea' ? (
                    <div className="relative">
                        <textarea
                            value={value || ''}
                            onChange={handleInputChange}
                            placeholder={placeholder}
                            rows={4}
                            className={`w-full bg-white border border-gray-300 rounded-md px-3 py-2 text-sm text-gray-900 focus:border-violet-500 focus:ring-1 focus:ring-violet-500 outline-none transition-colors ${mono ? 'font-mono' : ''}`}
                        />
                        {maxHint && <span className="absolute right-3 bottom-3 text-xs text-gray-400">max {maxHint}</span>}
                    </div>
                ) : (
                    <div className="relative">
                        <input
                            type={type}
                            value={value || ''}
                            onChange={handleInputChange}
                            placeholder={placeholder}
                            className={`w-full bg-white border border-gray-300 rounded-md px-3 py-2 text-sm text-gray-900 focus:border-violet-500 focus:ring-1 focus:ring-violet-500 outline-none transition-colors ${mono ? 'font-mono' : ''}`}
                        />
                        {maxHint && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">max {maxHint}</span>}
                    </div>
                )
            ) : (
                <div className={`bg-gray-50 border border-gray-200 rounded-md px-3 py-2 text-sm text-gray-900 w-full flex items-center ${mono ? 'font-mono' : ''} ${disabled ? 'opacity-60' : ''} ${type === 'textarea' ? 'min-h-[100px] items-start whitespace-pre-wrap' : ''}`}>
                    {value || <span className="text-gray-400 italic">Not Provided</span>}
                </div>
            )}
        </div>
    );
};

const SectionHeader = ({ title, icon: Icon, isEditing, onEdit, onSave, onCancel, hideEditControls }) => (
    <div className="bg-gray-100/50 px-6 py-4 border-b border-gray-200 flex items-center justify-between">
        <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <Icon className="text-violet-600 w-5 h-5" />
            {title}
        </h3>
        {onEdit && !hideEditControls && (
            <div className="flex gap-2">
                {isEditing ? (
                    <>
                        <button onClick={onSave} className="p-2 bg-violet-600 text-white rounded-lg hover:bg-violet-700 transition">
                            <Save className="w-4 h-4" />
                        </button>
                        <button onClick={onCancel} className="p-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition">
                            <X className="w-4 h-4" />
                        </button>
                    </>
                ) : (
                    <button onClick={onEdit} className="p-2 text-gray-500 hover:text-violet-600 hover:bg-violet-50 rounded-lg transition">
                        <Edit2 className="w-4 h-4" />
                    </button>
                )}
            </div>
        )}
    </div>
);

const CounsellorProfile = () => {
    const navigate = useNavigate();
    const { user } = useSelector((state) => state.auth);
    const toast = useToast();
    const [counsellorData, setCounsellorData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [activeSection, setActiveSection] = useState('overview');
    const [editMode, setEditMode] = useState({});
    const [editData, setEditData] = useState({});
    const [missingDocs, setMissingDocs] = useState([]);

    // Refs for scrolling
    const sectionRefs = {
        overview: useRef(null),
        company: useRef(null),
        business: useRef(null),
        expertise: useRef(null),
        documents: useRef(null)
    };

    useEffect(() => {
        let userId = user?.id || user?._id;

        // If staff, fetch the parent counsellor's profile instead
        if (user?.role === ROLES.COUNSELLOR_STAFF) {
            userId = user?.counsellor_id;
        }

        if (userId) {
            fetchCounsellorProfile(userId);
        }
    }, [user?.id, user?._id, user?.counsellor_id, user?.role]);

    useEffect(() => {
        if (counsellorData) {
            const requiredDocs = ['idProof', 'companyLicence', 'agentPhoto', 'companyPhoto', 'identityDocument', 'companyRegistration', 'resume'];
            const uploadedDocs = counsellorData.documents ? Object.keys(counsellorData.documents).filter(k => counsellorData.documents[k]) : [];
            const missing = requiredDocs.filter(doc => !uploadedDocs.includes(doc));
            setMissingDocs(missing);
        }
    }, [counsellorData]);

    const fetchCounsellorProfile = async (userId) => {
        try {
            setLoading(true);
            const response = await counsellorService.getCounsellorById(userId);
            const data = response.data?.counsellor || response.counsellor || response.data || response;
            setCounsellorData(data);
        } catch (err) {
            console.error('Error fetching counsellor profile:', err);
            toast.error('Failed to load profile data');
        } finally {
            setLoading(false);
        }
    };

    const getFullUrl = (url) => {
        if (!url || typeof url !== 'string') return '';
        if (url.startsWith('http')) return url;
        const backendUrl = import.meta.env.VITE_API_URL?.replace('/api', '');
        return `${backendUrl}/${url.startsWith('/') ? '' : '/'}${url}`;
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
                container.scrollTo({ top: targetScroll, behavior: "smooth" });
            } else {
                const elementPosition = element.getBoundingClientRect().top;
                const offsetPosition = elementPosition + window.pageYOffset - offset;
                window.scrollTo({ top: offsetPosition, behavior: "smooth" });
            }
        }
    };

    const handleEditToggle = (section) => {
        setEditMode(prev => ({ ...prev, [section]: true }));
        setEditData({ ...counsellorData });
    };

    const handleCancelEdit = (section) => {
        setEditMode(prev => ({ ...prev, [section]: false }));
        setEditData({});
    };

    const handleFieldChange = (field, value) => {
        setEditData(prev => ({ ...prev, [field]: value }));
    };

    const handleSaveEdit = async (section) => {
        try {
            setLoading(true);
            const response = await counsellorService.updateMe(editData);
            if (response.success) {
                setCounsellorData(editData);
                setEditMode(prev => ({ ...prev, [section]: false }));
                toast.success('Section updated successfully');
            }
        } catch (err) {
            toast.error(err.response?.data?.message || 'Update failed');
        } finally {
            setLoading(false);
        }
    };

    if (loading && !counsellorData) {
        return (
            <div className="flex justify-center items-center min-h-[60vh]">
                <div className="flex flex-col items-center gap-4">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-violet-600"></div>
                    <p className="text-gray-500 font-medium">Loading profile data...</p>
                </div>
            </div>
        );
    }

    if (!counsellorData) {
        return (
            <div className="flex justify-center items-center min-h-[60vh] bg-gray-50 p-4">
                <div className="text-center p-8 bg-white rounded-2xl shadow-lg border border-red-100 max-w-md">
                    <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
                        <XCircle className="w-8 h-8" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900 mb-2">Failed to Load Profile</h2>
                    <p className="text-gray-500 mb-6 text-sm">We ran into an issue loading your profile data. Please try again or contact support.</p>
                    <button
                        onClick={() => window.location.reload()}
                        className="px-6 py-2.5 bg-gray-900 text-white rounded-xl font-bold hover:bg-black transition-all text-sm"
                    >
                        Reload Page
                    </button>
                </div>
            </div>
        );
    }

    const navItems = [
        { id: 'overview', label: 'Overview', icon: User },
        { id: 'company', label: 'Company', icon: Building },
        { id: 'business', label: 'Metrics', icon: TrendingUp },
        { id: 'expertise', label: 'Expertise', icon: Award },
        { id: 'documents', label: 'Documents', icon: FileText },
    ];

    const getStatusColor = (status) => {
        switch (status) {
            case 'approved': return 'bg-green-100 text-green-700 border-green-200';
            case 'pending': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
            case 'declined': return 'bg-red-100 text-red-700 border-red-200';
            default: return 'bg-gray-100 text-gray-700 border-gray-200';
        }
    };

    return (
        <div className="max-w-[1500px] mx-auto space-y-10">
            <div className="flex items-center justify-between pb-2">
                <button
                    onClick={() => navigate('/dashboard')}
                    className="flex items-center gap-3 px-6 py-3 bg-white text-gray-700 rounded-2xl shadow-sm border border-gray-100 hover:bg-gray-50 transition-all font-black text-sm"
                >
                    <ChevronLeft className="w-5 h-5" />
                    Back
                </button>
                <div className="flex items-center gap-3">
                    {counsellorData?.counsellorCode && (
                        <span className="px-3 py-1 bg-violet-50 text-violet-700 border border-violet-200 rounded-full text-xs font-black">
                            ID: {counsellorData.counsellorCode}
                        </span>
                    )}
                    <span className={`px-3 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 ${getStatusColor(counsellorData?.approvalStatus)}`}>
                        {counsellorData?.approvalStatus === 'approved' && <CheckCircle2 className="w-3 h-3" />}
                        {counsellorData?.approvalStatus === 'pending' && <Clock className="w-3 h-3" />}
                        {(counsellorData?.approvalStatus || 'pending').toUpperCase()}
                    </span>
                </div>
            </div>

            <div className="">
                <div className="bg-white/90 p-1.5 rounded-2xl border border-gray-200 shadow-xl shadow-gray-200/50 max-w-4xl mx-auto flex overflow-x-auto no-scrollbar gap-1">
                    {navItems.map((item) => (
                        <button
                            key={item.id}
                            onClick={() => scrollToSection(item.id)}
                            className={`whitespace-nowrap flex-1 px-6 py-3 rounded-xl text-sm font-black transition-all ${activeSection === item.id
                                ? 'bg-violet-600 text-white shadow-lg shadow-violet-100 scale-105'
                                : 'text-gray-500 hover:bg-violet-50 hover:text-violet-600'
                                }`}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div ref={sectionRefs.overview} className="lg:col-span-4 sticky top-20 w-full space-y-6">
                    <div className="bg-white rounded-2xl shadow-2xl shadow-gray-200/50 border border-gray-100 overflow-hidden w-full">
                        <div className="h-32 bg-gradient-to-br from-violet-600 to-indigo-700 relative">
                            <div className="absolute inset-0 bg-white/10 backdrop-blur-[1px]"></div>
                        </div>
                        <div className="px-6 pb-8 relative">
                            <div className="flex justify-center -mt-16 mb-4">
                                <div className="p-1.5 bg-white rounded-full shadow-md">
                                    <div className="w-28 h-28 bg-violet-50 rounded-full flex items-center justify-center border-4 border-white overflow-hidden relative">
                                        {(() => {
                                            const docs = counsellorData?.documents || {};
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
                                            return <UserCircle2 className="w-16 h-16 text-violet-500" />;
                                        })()}
                                        <div className="hidden absolute inset-0 items-center justify-center bg-violet-50">
                                            <UserCircle2 className="w-16 h-16 text-violet-500" />
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div className="text-center space-y-1">
                                <h2 className="text-2xl font-bold text-gray-900">
                                    {counsellorData?.firstName} {counsellorData?.lastName}
                                </h2>
                                <p className="text-violet-600 font-medium text-sm">{counsellorData?.designation || 'Specialist Counsellor'}</p>
                                <div className="flex items-center justify-center gap-2 text-gray-500 text-sm mt-2">
                                    <MapPin className="w-3.5 h-3.5" />
                                    {counsellorData?.city}, {counsellorData?.country}
                                </div>
                            </div>

                            <div className="mt-8 space-y-3">
                                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-violet-100 flex items-center justify-center text-violet-600">
                                            <Mail className="w-4 h-4" />
                                        </div>
                                        <div className="text-left">
                                            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Email</p>
                                            <p className="text-xs font-semibold text-gray-700 truncate max-w-[150px]">{counsellorData?.email}</p>
                                        </div>
                                    </div>
                                    <button onClick={() => window.location.href = `mailto:${counsellorData?.email}`} className="text-violet-600 hover:text-violet-700">
                                        <ExternalLink className="w-4 h-4" />
                                    </button>
                                </div>

                                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-indigo-100 flex items-center justify-center text-indigo-600">
                                            <Phone className="w-4 h-4" />
                                        </div>
                                        <div className="text-left">
                                            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Phone</p>
                                            <p className="text-xs font-semibold text-gray-700 font-mono">{counsellorData?.phone}</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-600">
                                            <Building className="w-4 h-4" />
                                        </div>
                                        <div className="text-left">
                                            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Company</p>
                                            <p className="text-xs font-semibold text-gray-700">{counsellorData?.companyName}</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="lg:col-span-8 space-y-8">
                    <div ref={sectionRefs.overview} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                        <SectionHeader title="Primary Identity" icon={User} />
                        <div className="p-8">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                                <div className="md:col-span-2">
                                    <DataField label="Counsellor ID" value={counsellorData.counsellorCode} isEditing={false} disabled={true} mono={true} />
                                </div>
                                <DataField label="First Name" value={editMode.overview ? editData.firstName : counsellorData.firstName} isEditing={editMode.overview} onChange={(v) => handleFieldChange('firstName', v)} validationType="alpha" />
                                <DataField label="Last Name" value={editMode.overview ? editData.lastName : counsellorData.lastName} isEditing={editMode.overview} onChange={(v) => handleFieldChange('lastName', v)} validationType="alpha" />
                                <DataField label="Primary Email" value={editMode.overview ? editData.email : counsellorData.email} isEditing={editMode.overview} onChange={(v) => handleFieldChange('email', v)} disabled={true} />
                                <DataField label="Contact Number" value={editMode.overview ? editData.phone : counsellorData.phone} isEditing={editMode.overview} onChange={(v) => handleFieldChange('phone', v)} mono={true} validationType="number" />
                                <DataField label="Job Designation" value={editMode.overview ? editData.designation : counsellorData.designation} isEditing={editMode.overview} onChange={(v) => handleFieldChange('designation', v)} validationType="alpha" />
                                <DataField label="Experience Level" value={editMode.overview ? editData.experience : counsellorData.experience} isEditing={editMode.overview} onChange={(v) => handleFieldChange('experience', v)} />
                            </div>
                        </div>
                    </div>

                    <div ref={sectionRefs.company} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                        <SectionHeader title="Career Profile" icon={Building} />
                        <div className="p-8">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                                <div className="md:col-span-2">
                                    <DataField label="Institution/Organization" value={editMode.company ? editData.companyName : counsellorData.companyName} isEditing={editMode.company} onChange={(v) => handleFieldChange('companyName', v)} validationType="alpha" />
                                </div>
                                <div className="md:col-span-2">
                                    <DataField label="Professional Address" value={editMode.company ? editData.address : counsellorData.address} isEditing={editMode.company} onChange={(v) => handleFieldChange('address', v)} type="textarea" />
                                </div>
                                <DataField label="City" value={editMode.company ? editData.city : counsellorData.city} isEditing={editMode.company} onChange={(v) => handleFieldChange('city', v)} validationType="alpha" />
                                <DataField label="State/Province" value={editMode.company ? editData.state : counsellorData.state} isEditing={editMode.company} onChange={(v) => handleFieldChange('state', v)} validationType="alpha" />
                                <DataField label="Zip/Postal Code" value={editMode.company ? editData.pincode : counsellorData.pincode} isEditing={editMode.company} onChange={(v) => handleFieldChange('pincode', v)} mono={true} validationType="number" />
                                <DataField label="Operating Country" value={editMode.company ? editData.country : counsellorData.country} isEditing={editMode.company} onChange={(v) => handleFieldChange('country', v)} validationType="alpha" />
                            </div>
                        </div>
                    </div>

                    <div ref={sectionRefs.business} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                        <SectionHeader
                            title="Professional Metrics"
                            icon={TrendingUp}
                            isEditing={editMode.business}
                            onEdit={() => handleEditToggle('business')}
                            onSave={() => handleSaveEdit('business')}
                            onCancel={() => handleCancelEdit('business')}
                            hideEditControls={user?.role === ROLES.COUNSELLOR_STAFF}
                        />
                        <div className="p-8">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                                <div className="bg-violet-50/50 p-4 rounded-xl border border-violet-100 flex items-center gap-4">
                                    <div className="w-12 h-12 rounded-full bg-violet-100 flex items-center justify-center text-violet-600 shrink-0"><Users className="w-6 h-6" /></div>
                                    <div className="flex-1"><DataField label="Active Students" value={editMode.business ? editData.currentStudents : counsellorData.currentStudents} isEditing={editMode.business} onChange={(v) => handleFieldChange('currentStudents', v)} /></div>
                                </div>
                                <div className="bg-purple-50/50 p-4 rounded-xl border border-purple-100 flex items-center gap-4">
                                    <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center text-purple-600 shrink-0"><Award className="w-6 h-6" /></div>
                                    <div className="flex-1"><DataField label="Annual Target" value={editMode.business ? editData.expectedStudents : counsellorData.expectedStudents} isEditing={editMode.business} onChange={(v) => handleFieldChange('expectedStudents', v)} /></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div ref={sectionRefs.expertise} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                        <SectionHeader
                            title="Expertise & Advice"
                            icon={Award}
                            isEditing={editMode.expertise}
                            onEdit={() => handleEditToggle('expertise')}
                            onSave={() => handleSaveEdit('expertise')}
                            onCancel={() => handleCancelEdit('expertise')}
                            hideEditControls={user?.role === ROLES.COUNSELLOR_STAFF}
                        />
                        <div className="p-8">
                            <div className="space-y-6">
                                <div>
                                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Specializations</p>
                                    <div className="flex flex-wrap gap-2">
                                        {counsellorData?.specialization?.map((item, idx) => (
                                            <span key={idx} className="px-3 py-1.5 bg-violet-50 text-violet-700 rounded-lg text-sm font-medium border border-violet-100">{item}</span>
                                        )) || <span className="text-gray-400 italic text-sm">No specializations listed</span>}
                                    </div>
                                </div>
                                <div className="pt-4 border-t border-gray-100">
                                    <DataField label="Professional Pitch" value={editMode.expertise ? editData.whyPartner : counsellorData.whyPartner} isEditing={editMode.expertise} onChange={(v) => handleFieldChange('whyPartner', v)} type="textarea" />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div ref={sectionRefs.documents} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                        <SectionHeader title="Verification Documents" icon={FileText} />
                        <div className="p-8">
                            <CounsellorDocumentUpload counsellor={counsellorData} onUploadSuccess={() => fetchCounsellorProfile(counsellorData._id || counsellorData.id)} isAdmin={false} />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CounsellorProfile;
