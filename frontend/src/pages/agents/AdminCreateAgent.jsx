import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ArrowLeft, ArrowRight, Check, AlertCircle, Upload, X,
    User, Building, Target, Award, FileText, CheckCircle2, Mail
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import { useToast } from '../../components/ui/toast';
import agentService from '../../services/agentService';
import apiClient from '../../services/apiClient';
import { agentSourceService } from '../../services/agentSourceService';
import { validateAgentStep, validateAgentFile } from '../../utils/validation/agent/agentValidation';

const AdminCreateAgent = () => {
    const navigate = useNavigate();
    const toast = useToast();

    const [formData, setFormData] = useState({
        firstName: '',
        lastName: '',
        email: '',
        email2: '',
        email3: '',
        phone: '',
        countryCode: '+91',
        alternatePhone: '',
        alternatePhone2: '',
        alternateCountryCode: '+91',
        alternateCountryCode2: '+91',
        companyName: '',
        source: '',
        companyType: '',
        registrationNumber: '',
        establishedYear: '',
        website: '',
        address: '',
        city: '',
        state: '',
        pincode: '',
        country: 'India',
        designation: '',
        experience: '',
        qualification: '',
        specialization: [],
        currentStudents: '',
        annualRevenue: '',
        teamSize: '',
        servicesOffered: [],
        partnershipType: '',
        expectedStudents: '',
        marketingBudget: '',
        references: '',
        whyPartner: '',
        additionalInfo: '',
        termsAccepted: true,
        dataConsent: true,
        latitude: '',
        longitude: '',
        documents: {
            idProof: null,
            companyLicence: null,
            agentPhoto: null,
            identityDocument: null,
            companyRegistration: null,
            resume: null,
            companyPhoto: null
        }
    });

    const [currentStep, setCurrentStep] = useState(1);
    const [errors, setErrors] = useState({});
    const [sendWelcomeEmail, setSendWelcomeEmail] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [countries, setCountries] = useState([]);
    const [isLoadingCountries, setIsLoadingCountries] = useState(false);
    const [agentSources, setAgentSources] = useState([]);
    const [isLoadingSources, setIsLoadingSources] = useState(false);

    useEffect(() => {
        const fetchCountries = async () => {
            setIsLoadingCountries(true);
            try {
                const response = await apiClient.get('/countries');
                if (response.data?.success) {
                    setCountries(response.data.data);
                }
            } catch (error) {
                console.error("Failed to fetch countries:", error);
            } finally {
                setIsLoadingCountries(false);
            }
        };

        const fetchAgentSources = async () => {
            setIsLoadingSources(true);
            try {
                const response = await agentSourceService.getAllAgentSources();
                if (response?.success) {
                    setAgentSources(response.data || []);
                }
            } catch (error) {
                console.error("Failed to fetch agent sources:", error);
            } finally {
                setIsLoadingSources(false);
            }
        };

        fetchCountries();
        fetchAgentSources();
    }, []);

    const totalSteps = 6;

    const handleInputChange = (field, value) => {
        // Numeric only validation for phone fields and pincode
        if (['phone', 'alternatePhone', 'alternatePhone2', 'pincode'].includes(field)) {
            const numericValue = value.replace(/[^0-9]/g, '');
            // Limit phone to 10 digits
            if (['phone', 'alternatePhone', 'alternatePhone2'].includes(field) && numericValue.length > 10) return;
            // Limit pincode to 6 digits
            if (field === 'pincode' && numericValue.length > 6) return;
            // NEW: Limit establishedYear to 4 digits
            if (field === 'establishedYear' && numericValue.length > 4) return;
            setFormData(prev => ({ ...prev, [field]: numericValue }));
        } else if (['firstName', 'lastName', 'qualification', 'designation'].includes(field)) {
            // Alphabets and spaces only for specific fields
            const alphaValue = value.replace(/[^A-Za-z\s]/g, '');
            setFormData(prev => ({ ...prev, [field]: alphaValue }));
        } else if (['latitude', 'longitude'].includes(field)) {
            // Allow only decimal coordinate characters for geolocation fields
            const geoValue = value.replace(/[^0-9.-]/g, '');
            setFormData(prev => ({ ...prev, [field]: geoValue }));
        } else {
            setFormData(prev => ({ ...prev, [field]: value }));
        }

        // Clear error when user types
        if (errors[field]) {
            setErrors(prev => ({ ...prev, [field]: null }));
        }
    };

    const handleArrayChange = (field, value, checked) => {
        const updated = checked
            ? [...formData[field], value]
            : formData[field].filter(item => item !== value);
        setFormData(prev => ({ ...prev, [field]: updated }));
    };

    const handleFileUpload = (fieldName, file) => {
        if (!file) {
            setFormData(prev => ({
                ...prev,
                documents: { ...prev.documents, [fieldName]: null }
            }));
            return;
        }

        // Centralized file validation
        const { isValid, error } = validateAgentFile(fieldName, file);
        if (!isValid) {
            toast.error(error);
            return;
        }

        setFormData(prev => ({
            ...prev,
            documents: { ...prev.documents, [fieldName]: file }
        }));
        toast.success(`${fieldName.replace(/([A-Z])/g, ' $1').trim()} uploaded successfully`);
    };

    const isStepValid = () => {
        switch (currentStep) {
            case 1:
                return formData.firstName && formData.lastName && formData.email &&
                    formData.phone && formData.designation &&
                    formData.experience && formData.source;
            case 2:
                const currentYear = new Date().getFullYear();
                const year = parseInt(formData.establishedYear);
                const isYearValid = year && year <= currentYear && year >= 1900;
                // Added registrationNumber as required (website is optional for admin)
                return formData.companyName && formData.companyType && isYearValid &&
                    formData.address && formData.city && formData.state && formData.pincode &&
                    formData.registrationNumber;
            case 3:
                return formData.specialization.length > 0 && formData.servicesOffered.length > 0 &&
                    formData.currentStudents && formData.teamSize;
            case 4:
                return formData.partnershipType && formData.expectedStudents && formData.whyPartner;
            case 5:
                // Documents are optional for admin
                return true;
            case 6:
                return true;
            default:
                return false;
        }
    };

    const nextStep = () => {
        const { isValid, newErrors } = validateAgentStep(currentStep, formData, { isAdmin: true });

        if (isValid) {
            setCurrentStep(currentStep + 1);
            window.scrollTo(0, 0);
            setErrors({});
        } else {
            setErrors(newErrors);
            toast.error("Please fix the errors before proceeding");
        }
    };

    const prevStep = () => {
        if (currentStep > 1) {
            setCurrentStep(currentStep - 1);
            window.scrollTo(0, 0);
        }
    };

    const handleFormKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (currentStep < 6) {
                nextStep();
            } else if (currentStep === 6) {
                handleSubmit(e);
            }
        }
    };

    const handleSubmit = async (e) => {
        if (e) e.preventDefault();

        // Safety Guard: Only allow submission if we are actually on the review step (Step 6)
        if (currentStep !== 6) {
            return;
        }

        // Final validation for Step 6
        const { isValid, newErrors } = validateAgentStep(6, formData, { isAdmin: true });
        if (!isValid) {
            setErrors(newErrors);
            toast.error("Please fix errors before submitting");
            return;
        }

        setIsSubmitting(true);

        try {
            // 1. Create agent first
            const submissionData = {
                ...formData,
                sendEmail: sendWelcomeEmail
            };
            // Documents are handled separately, so remove them from the main submissionData
            delete submissionData.documents;

            const result = await agentService.createAgent(submissionData);

            if (result.success && result.data?.agent?._id) {
                const newAgentId = result.data.agent._id;
                const hasDocuments = Object.values(formData.documents).some(doc => doc !== null);

                if (hasDocuments) {
                    // 2. Upload documents
                    const docFormData = new FormData();
                    Object.entries(formData.documents).forEach(([key, file]) => {
                        if (file) docFormData.append(key, file);
                    });

                    await agentService.uploadBulkDocuments(newAgentId, docFormData);
                    toast.success("Agent created and documents uploaded!");
                } else {
                    toast.success("Agent created successfully!");
                }
                navigate('/agents');
            } else {
                throw new Error('Failed to create agent');
            }

        } catch (error) {
            const msg = error.response?.data?.message || error.message || 'Failed to create agent.';
            toast.error(msg);
        } finally {
            setIsSubmitting(false);
        }
    };

    const steps = [
        { id: 1, title: 'Personal', icon: User },
        { id: 2, title: 'Company', icon: Building },
        { id: 3, title: 'Expertise', icon: Target },
        { id: 4, title: 'Partnership', icon: Award },
        { id: 5, title: 'Documents', icon: FileText },
        { id: 6, title: 'Review', icon: CheckCircle2 }
    ];

    const states = [
        'Andhra Pradesh',
        'Arunachal Pradesh',
        'Assam',
        'Bihar',
        'Chhattisgarh',
        'Goa',
        'Gujarat',
        'Haryana',
        'Himachal Pradesh',
        'Jharkhand',
        'Karnataka',
        'Kerala',
        'Madhya Pradesh',
        'Maharashtra',
        'Manipur',
        'Meghalaya',
        'Mizoram',
        'Nagaland',
        'Odisha',
        'Punjab',
        'Rajasthan',
        'Sikkim',
        'Tamil Nadu',
        'Telangana',
        'Tripura',
        'Uttar Pradesh',
        'Uttarakhand',
        'West Bengal',
        'Andaman and Nicobar Islands',
        'Chandigarh',
        'Dadra and Nagar Haveli and Daman and Diu',
        'Delhi (NCT)',
        'Jammu and Kashmir',
        'Ladakh',
        'Lakshadweep',
        'Puducherry'
    ];

    const specializationOptions = [
        'MBBS Admissions', 'Medical Counseling', 'Visa Assistance', 'International Admissions',
        'Student Support', 'Career Guidance', 'NEET Coaching', 'Abroad Studies', 'Scholarship Guidance',
        'University Partnerships', 'Student Mentoring', 'Documentation', 'Pre-departure Support'
    ];

    const servicesOptions = [
        'Admission Counseling', 'Visa Processing', 'Accommodation Assistance', 'Travel Arrangements',
        'Document Verification', 'Scholarship Guidance', 'Career Counseling', 'Test Preparation',
        'University Selection', 'Application Processing', 'Financial Planning', 'Post-arrival Support'
    ];

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col py-10 px-4">
            <div className="w-full">
                {/* Header */}
                <PageHeader
                    breadcrumbs={[
                        { label: 'Dashboard', link: '/dashboard' },
                        { label: 'Agents', link: '/agents' },
                        { label: 'Create Agent' }
                    ]}
                />

                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-gray-900">Create New Agent</h1>
                    <p className="text-gray-500 mt-1">Add a new agent to the system with complete details.</p>
                </div>

                {/* Horizontal Stepper */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
                    <div className="flex items-center justify-between relative">
                        {/* Connecting Line */}
                        <div className="absolute top-1/2 left-0 w-full h-0.5 bg-gray-100 -translate-y-1/2 z-0" />
                        <div
                            className="absolute top-1/2 left-0 h-0.5 bg-indigo-500 -translate-y-1/2 z-0 transition-all duration-500"
                            style={{ width: `${((currentStep - 1) / (totalSteps - 1)) * 100}%` }}
                        />

                        {steps.map((step) => {
                            const StepIcon = step.icon;
                            return (
                                <div key={step.id} className="relative z-10 flex flex-col items-center">
                                    <div className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all duration-300 ${currentStep === step.id ? 'bg-indigo-600 border-indigo-600 text-white shadow-lg' :
                                        currentStep > step.id ? 'bg-indigo-500 border-indigo-500 text-white' : 'bg-white border-gray-200 text-gray-400'
                                        }`}>
                                        {currentStep > step.id ? <CheckCircle2 size={20} /> : <StepIcon size={18} />}
                                    </div>
                                    <span className={`absolute -bottom-6 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${currentStep === step.id ? 'text-indigo-600' : 'text-gray-400'
                                        }`}>
                                        {step.title}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Form Card */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                    <form onSubmit={(e) => e.preventDefault()} onKeyDown={handleFormKeyDown} className="p-8 md:p-10">
                        {/* Step 1: Personal Information */}
                        {currentStep === 1 && (
                            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
                                <div className="border-b border-gray-100 pb-4">
                                    <h2 className="text-xl font-bold text-gray-900">Personal Information</h2>
                                    <p className="text-sm text-gray-500">Provide agent's official contact details.</p>
                                </div>

                                <div className="rounded-xl border border-indigo-100 bg-gradient-to-r from-indigo-50/70 via-white to-indigo-50/40 p-4 md:p-5">
                                    <div className="flex items-start justify-between gap-3 mb-3">
                                        <div>
                                            <h3 className="text-sm font-bold text-indigo-800">Agent Source</h3>
                                            <p className="text-xs text-gray-600 mt-0.5">Select where this lead originated from before filling details.</p>
                                        </div>
                                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full bg-indigo-100 text-indigo-700 border border-indigo-200">
                                            Required
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4 items-start">
                                        <div className="md:col-span-2">
                                            <label className="text-xs font-semibold text-gray-700 uppercase tracking-wide">Add Source</label>
                                            <select
                                                value={formData.source}
                                                onChange={(e) => handleInputChange('source', e.target.value)}
                                                className={`mt-1.5 w-full px-4 py-3 bg-white border ${errors.source ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none`}
                                                disabled={isLoadingSources}
                                            >
                                                <option value="">{isLoadingSources ? 'Loading sources...' : 'Select Source'}</option>
                                                {agentSources.map((source) => (
                                                    <option key={source._id} value={source._id}>
                                                        {source.name}
                                                    </option>
                                                ))}
                                            </select>
                                            {errors.source && <p className="text-red-500 text-xs mt-1">{errors.source}</p>}
                                        </div>

                                        <div className="hidden md:block md:pt-6">
                                            <div className="rounded-lg border border-gray-200 bg-white px-3 py-2.5">
                                                <p className="text-[11px] uppercase tracking-wide text-gray-500 font-semibold mb-1">Selected Source</p>
                                                <p className="text-sm font-semibold text-gray-800 truncate">
                                                    {agentSources.find((item) => item._id === formData.source)?.name || "Not selected"}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">First Name</label>
                                        <input type="text" value={formData.firstName} onChange={(e) => handleInputChange('firstName', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.firstName ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="John" />
                                        {errors.firstName && <p className="text-red-500 text-xs mt-1">{errors.firstName}</p>}
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Last Name</label>
                                        <input type="text" value={formData.lastName} onChange={(e) => handleInputChange('lastName', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.lastName ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="Doe" />
                                        {errors.lastName && <p className="text-red-500 text-xs mt-1">{errors.lastName}</p>}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                                    <div className="space-y-1.5 md:col-span-6">
                                        <label className="text-sm font-semibold text-gray-700">Email Address 1 *</label>
                                        <input type="email" value={formData.email} onChange={(e) => handleInputChange('email', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.email ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="john@example.com" />
                                        {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}
                                    </div>
                                    <div className="space-y-1.5 md:col-span-6">
                                        <label className="text-sm font-semibold text-gray-700">Email Address 2</label>
                                        <input
                                            type="email"
                                            value={formData.email2}
                                            onChange={(e) => handleInputChange('email2', e.target.value)}
                                            className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all"
                                            placeholder="Optional"
                                        />
                                    </div>
                                    <div className="space-y-1.5 md:col-span-6">
                                        <label className="text-sm font-semibold text-gray-700">Email Address 3</label>
                                        <input
                                            type="email"
                                            value={formData.email3}
                                            onChange={(e) => handleInputChange('email3', e.target.value)}
                                            className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all"
                                            placeholder="Optional"
                                        />
                                    </div>
                                    <div className="space-y-1.5 md:col-span-6">
                                        <label className="text-sm font-semibold text-gray-700">Phone Number 1</label>
                                        <div className="flex gap-2">
                                            <select
                                                value={formData.countryCode}
                                                onChange={(e) => handleInputChange('countryCode', e.target.value)}
                                                className="w-24 px-2 py-3 bg-white border border-gray-300 rounded-lg text-sm outline-none"
                                            >
                                                {countries.map((c, i) => (
                                                    <option key={`${c.code}-${i}`} value={`+${c.phone[0]}`}>
                                                        {c.code} (+{c.phone[0]})
                                                    </option>
                                                ))}
                                                {countries.length === 0 && <option value="+91">IN (+91)</option>}
                                            </select>
                                            <input type="tel" value={formData.phone} onChange={(e) => handleInputChange('phone', e.target.value)}
                                                className={`flex-1 px-4 py-3 bg-white border ${errors.phone ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="00000 00000" />
                                        </div>
                                        {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone}</p>}
                                    </div>
                                    <div className="space-y-1.5 md:col-span-6">
                                        <label className="text-sm font-semibold text-gray-700">Phone Number 2</label>
                                        <div className="flex gap-2">
                                            <select
                                                value={formData.alternateCountryCode}
                                                onChange={(e) => handleInputChange('alternateCountryCode', e.target.value)}
                                                className="w-24 px-2 py-3 bg-white border border-gray-300 rounded-lg text-sm outline-none"
                                            >
                                                {countries.map((c, i) => (
                                                    <option key={`alt-${c.code}-${i}`} value={`+${c.phone[0]}`}>
                                                        {c.code} (+{c.phone[0]})
                                                    </option>
                                                ))}
                                                {countries.length === 0 && <option value="+91">IN (+91)</option>}
                                            </select>
                                            <input type="tel" value={formData.alternatePhone} onChange={(e) => handleInputChange('alternatePhone', e.target.value)}
                                                className="flex-1 px-4 py-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all" placeholder="Optional" />
                                        </div>
                                    </div>
                                    <div className="space-y-1.5 md:col-span-6">
                                        <label className="text-sm font-semibold text-gray-700">Phone Number 3</label>
                                        <div className="flex gap-2">
                                            <select
                                                value={formData.alternateCountryCode2}
                                                onChange={(e) => handleInputChange('alternateCountryCode2', e.target.value)}
                                                className="w-24 px-2 py-3 bg-white border border-gray-300 rounded-lg text-sm outline-none"
                                            >
                                                {countries.map((c, i) => (
                                                    <option key={`alt2-${c.code}-${i}`} value={`+${c.phone[0]}`}>
                                                        {c.code} (+{c.phone[0]})
                                                    </option>
                                                ))}
                                                {countries.length === 0 && <option value="+91">IN (+91)</option>}
                                            </select>
                                            <input
                                                type="tel"
                                                value={formData.alternatePhone2}
                                                onChange={(e) => handleInputChange('alternatePhone2', e.target.value)}
                                                className="flex-1 px-4 py-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all"
                                                placeholder="Optional"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Highest Qualification</label>
                                        <input type="text" value={formData.qualification} onChange={(e) => handleInputChange('qualification', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.qualification ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="e.g. MBA, B.Tech" />
                                        {errors.qualification && <p className="text-red-500 text-xs mt-1">{errors.qualification}</p>}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Designation</label>
                                        <input type="text" value={formData.designation} onChange={(e) => handleInputChange('designation', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.designation ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="CEO / Manager" />
                                        {errors.designation && <p className="text-red-500 text-xs mt-1">{errors.designation}</p>}
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Years of Experience</label>
                                        <select value={formData.experience} onChange={(e) => handleInputChange('experience', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.experience ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none cursor-pointer`}>
                                            <option value="">Select experience</option>
                                            <option value="1-2 years">1-2 years</option>
                                            <option value="3-5 years">3-5 years</option>
                                            <option value="6-10 years">6-10 years</option>
                                            <option value="11-15 years">11-15 years</option>
                                            <option value="15+ years">15+ years</option>
                                        </select>
                                        {errors.experience && <p className="text-red-500 text-xs mt-1">{errors.experience}</p>}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Step 2: Company Information */}
                        {currentStep === 2 && (
                            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
                                <div className="border-b border-gray-100 pb-4">
                                    <h2 className="text-xl font-bold text-gray-900">Company Details</h2>
                                    <p className="text-sm text-gray-500">Information about the business or agency.</p>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-gray-700">Legal Company Name</label>
                                    <input type="text" value={formData.companyName} onChange={(e) => handleInputChange('companyName', e.target.value)}
                                        className={`w-full px-4 py-3 bg-white border ${errors.companyName ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="Enter company name" />
                                    {errors.companyName && <p className="text-red-500 text-xs mt-1">{errors.companyName}</p>}
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Company Type</label>
                                        <select value={formData.companyType} onChange={(e) => handleInputChange('companyType', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.companyType ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none`}>
                                            <option value="">Select type</option>
                                            <option value="Private Limited">Private Limited</option>
                                            <option value="Public Limited">Public Limited</option>
                                            <option value="Partnership">Partnership</option>
                                            <option value="Proprietorship">Proprietorship</option>
                                            <option value="LLP">LLP</option>
                                            <option value="NGO">NGO / Trust</option>
                                        </select>
                                        {errors.companyType && <p className="text-red-500 text-xs mt-1">{errors.companyType}</p>}
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Registration Number</label>
                                        <input type="text" value={formData.registrationNumber} onChange={(e) => handleInputChange('registrationNumber', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.registrationNumber ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="Regn. Id" />
                                        {errors.registrationNumber && <p className="text-red-500 text-xs mt-1">{errors.registrationNumber}</p>}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Year Established</label>
                                        <input type="number" value={formData.establishedYear} onChange={(e) => handleInputChange('establishedYear', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.establishedYear || (formData.establishedYear && (parseInt(formData.establishedYear) > new Date().getFullYear() || parseInt(formData.establishedYear) < 1900)) ? 'border-red-500 focus:border-red-500' : 'border-gray-300 focus:border-indigo-500'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 text-gray-900 outline-none transition-all`} placeholder="e.g. 2018" />
                                        {errors.establishedYear && <p className="text-red-500 text-xs mt-1">{errors.establishedYear}</p>}
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Company Website</label>
                                        <input type="url" value={formData.website} onChange={(e) => handleInputChange('website', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.website ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="https://www.example.com" />
                                        {errors.website && <p className="text-red-500 text-xs mt-1">{errors.website}</p>}
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-gray-700">Office Address</label>
                                    <textarea rows={2} value={formData.address} onChange={(e) => handleInputChange('address', e.target.value)}
                                        className={`w-full px-4 py-3 bg-white border ${errors.address ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all resize-none`} placeholder="Full business address" />
                                    {errors.address && <p className="text-red-500 text-xs mt-1">{errors.address}</p>}
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Country</label>
                                        <select
                                            value={formData.country}
                                            onChange={(e) => handleInputChange('country', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.country ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none`}
                                            disabled={isLoadingCountries}
                                        >
                                            <option value="">{isLoadingCountries ? 'Loading...' : 'Select Country'}</option>
                                            {countries.length > 0
                                                ? countries.map((c, i) => (
                                                    <option key={`country-${c.code}-${i}`} value={c.name}>
                                                        {c.name}
                                                    </option>
                                                ))
                                                : <option value="India">India</option>
                                            }
                                        </select>
                                        {errors.country && <p className="text-red-500 text-xs mt-1">{errors.country}</p>}
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">City</label>
                                        <input type="text" value={formData.city} onChange={(e) => handleInputChange('city', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.city ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none`} placeholder="City" />
                                        {errors.city && <p className="text-red-500 text-xs mt-1">{errors.city}</p>}
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">State</label>
                                        <select value={formData.state} onChange={(e) => handleInputChange('state', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.state ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none`}>
                                            <option value="">Select State</option>
                                            {states.map(s => <option key={s} value={s}>{s}</option>)}
                                        </select>
                                        {errors.state && <p className="text-red-500 text-xs mt-1">{errors.state}</p>}
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">PIN Code</label>
                                        <input type="text" value={formData.pincode} onChange={(e) => handleInputChange('pincode', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.pincode ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none`} placeholder="6-digit PIN" />
                                        {errors.pincode && <p className="text-red-500 text-xs mt-1">{errors.pincode}</p>}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Latitude</label>
                                        <input
                                            type="text"
                                            value={formData.latitude}
                                            onChange={(e) => handleInputChange('latitude', e.target.value)}
                                            className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none"
                                            placeholder="e.g. 28.6139"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Longitude</label>
                                        <input
                                            type="text"
                                            value={formData.longitude}
                                            onChange={(e) => handleInputChange('longitude', e.target.value)}
                                            className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none"
                                            placeholder="e.g. 77.2090"
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Step 3: Expertise & Reach */}
                        {currentStep === 3 && (
                            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
                                <div className="border-b border-gray-100 pb-4">
                                    <h2 className="text-xl font-bold text-gray-900">Expertise & Reach</h2>
                                    <p className="text-sm text-gray-500">Highlight specializations and operational scale.</p>
                                </div>

                                <div className="space-y-3">
                                    <label className="text-sm font-semibold text-gray-700">Areas of Specialization</label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                        {specializationOptions.map(opt => (
                                            <label key={opt} className={`flex items-center p-2.5 rounded-lg border transition-all cursor-pointer ${formData.specialization.includes(opt) ? 'bg-indigo-50 border-indigo-400' : 'bg-gray-50 border-gray-200 hover:border-gray-300'} ${errors.specialization ? 'border-red-200' : ''}`}>
                                                <input type="checkbox" checked={formData.specialization.includes(opt)} onChange={(e) => handleArrayChange('specialization', opt, e.target.checked)} className="hidden" />
                                                <div className={`w-4 h-4 rounded border flex items-center justify-center mr-2.5 ${formData.specialization.includes(opt) ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-gray-300'}`}>
                                                    {formData.specialization.includes(opt) && <CheckCircle2 size={12} />}
                                                </div>
                                                <span className={`text-[12px] font-medium ${formData.specialization.includes(opt) ? 'text-indigo-900' : 'text-gray-600'}`}>{opt}</span>
                                            </label>
                                        ))}
                                    </div>
                                    {errors.specialization && <p className="text-red-500 text-xs mt-1">{errors.specialization}</p>}
                                </div>

                                <div className="space-y-3">
                                    <label className="text-sm font-semibold text-gray-700">Services Offered</label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                        {servicesOptions.map(opt => (
                                            <label key={opt} className={`flex items-center p-2.5 rounded-lg border transition-all cursor-pointer ${formData.servicesOffered.includes(opt) ? 'bg-indigo-50 border-indigo-400' : 'bg-gray-50 border-gray-200 hover:border-gray-300'} ${errors.servicesOffered ? 'border-red-200' : ''}`}>
                                                <input type="checkbox" checked={formData.servicesOffered.includes(opt)} onChange={(e) => handleArrayChange('servicesOffered', opt, e.target.checked)} className="hidden" />
                                                <div className={`w-4 h-4 rounded border flex items-center justify-center mr-2.5 ${formData.servicesOffered.includes(opt) ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-gray-300'}`}>
                                                    {formData.servicesOffered.includes(opt) && <CheckCircle2 size={12} />}
                                                </div>
                                                <span className={`text-[12px] font-medium ${formData.servicesOffered.includes(opt) ? 'text-indigo-900' : 'text-gray-600'}`}>{opt}</span>
                                            </label>
                                        ))}
                                    </div>
                                    {errors.servicesOffered && <p className="text-red-500 text-xs mt-1">{errors.servicesOffered}</p>}
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Student Base</label>
                                        <select value={formData.currentStudents} onChange={(e) => handleInputChange('currentStudents', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.currentStudents ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 text-sm`}>
                                            <option value="">Select range</option>
                                            <option value="1-50">1-50 students</option>
                                            <option value="51-100">51-100 students</option>
                                            <option value="101-250">101-250 students</option>
                                            <option value="251-500">251-500 students</option>
                                            <option value="500+">500+ students</option>
                                        </select>
                                        {errors.currentStudents && <p className="text-red-500 text-xs mt-1">{errors.currentStudents}</p>}
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Team Size</label>
                                        <select value={formData.teamSize} onChange={(e) => handleInputChange('teamSize', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.teamSize ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 text-sm`}>
                                            <option value="">Select size</option>
                                            <option value="1-5">1-5 members</option>
                                            <option value="6-10">6-10 members</option>
                                            <option value="11-25">11-25 members</option>
                                            <option value="26-50">26-50 members</option>
                                            <option value="50+">50+ members</option>
                                        </select>
                                        {errors.teamSize && <p className="text-red-500 text-xs mt-1">{errors.teamSize}</p>}
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Annual Revenue</label>
                                        <select value={formData.annualRevenue} onChange={(e) => handleInputChange('annualRevenue', e.target.value)}
                                            className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 text-sm">
                                            <option value="">Select range</option>
                                            <option value="Under 10 Lakhs">Under ₹10 Lakhs</option>
                                            <option value="10-25 Lakhs">₹10-25 Lakhs</option>
                                            <option value="25-50 Lakhs">₹25-50 Lakhs</option>
                                            <option value="50 Lakhs - 1 Crore">₹50 Lakhs - 1 Crore</option>
                                            <option value="1-5 Crores">₹1-5 Crores</option>
                                            <option value="5+ Crores">₹5+ Crores</option>
                                        </select>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Step 4: Partnership Intent */}
                        {currentStep === 4 && (
                            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
                                <div className="border-b border-gray-100 pb-4">
                                    <h2 className="text-xl font-bold text-gray-900">Partnership Intent</h2>
                                    <p className="text-sm text-gray-500">Share the vision for collaboration.</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Partnership Type</label>
                                        <select value={formData.partnershipType} onChange={(e) => handleInputChange('partnershipType', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.partnershipType ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900`}>
                                            <option value="">Select type</option>
                                            <option value="Authorized Representative">Authorized Representative</option>
                                            <option value="Regional Partner">Regional Partner</option>
                                            <option value="Referral Partner">Referral Partner</option>
                                            <option value="Franchise Partner">Franchise Partner</option>
                                        </select>
                                        {errors.partnershipType && <p className="text-red-500 text-xs mt-1">{errors.partnershipType}</p>}
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Students Target/Year</label>
                                        <select value={formData.expectedStudents} onChange={(e) => handleInputChange('expectedStudents', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.expectedStudents ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900`}>
                                            <option value="">Select range</option>
                                            <option value="10-25">10-25 students</option>
                                            <option value="26-50">26-50 students</option>
                                            <option value="51-100">51-100 students</option>
                                            <option value="100+">100+ students</option>
                                        </select>
                                        {errors.expectedStudents && <p className="text-red-500 text-xs mt-1">{errors.expectedStudents}</p>}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Annual Marketing Budget</label>
                                        <select value={formData.marketingBudget} onChange={(e) => handleInputChange('marketingBudget', e.target.value)}
                                            className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900">
                                            <option value="">Select budget</option>
                                            <option value="Under 1 Lakh">Under ₹1 Lakh</option>
                                            <option value="1-5 Lakhs">₹1-5 Lakhs</option>
                                            <option value="5-10 Lakhs">₹5-10 Lakhs</option>
                                            <option value="10+ Lakhs">₹10+ Lakhs</option>
                                        </select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Any Additional Info</label>
                                        <input type="text" value={formData.additionalInfo} onChange={(e) => handleInputChange('additionalInfo', e.target.value)}
                                            className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none" placeholder="Notes..." />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-gray-700">Why partner with us?</label>
                                    <textarea rows={3} value={formData.whyPartner} onChange={(e) => handleInputChange('whyPartner', e.target.value)}
                                        className={`w-full px-4 py-3 bg-white border ${errors.whyPartner ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none resize-none`} placeholder="Briefly describe the motivation" />
                                    {errors.whyPartner && <p className="text-red-500 text-xs mt-1">{errors.whyPartner}</p>}
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-gray-700">Professional References</label>
                                    <textarea rows={2} value={formData.references} onChange={(e) => handleInputChange('references', e.target.value)}
                                        className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none resize-none" placeholder="Ref contact details" />
                                </div>
                            </div>
                        )}

                        {/* Step 5: Documents (Optional for Admin) */}
                        {currentStep === 5 && (
                            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
                                <div className="border-b border-gray-100 pb-4">
                                    <h2 className="text-xl font-bold text-gray-900">Upload Documents</h2>
                                    <p className="text-sm text-gray-500">All documents are optional. Agent can upload later from their profile if needed.</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    {[
                                        { key: 'idProof', label: 'ID Proof (Aadhaar/PAN/Passport)', type: 'pdf', hint: 'Max 5MB' },
                                        { key: 'companyLicence', label: 'Company Licence', type: 'pdf', hint: 'Max 5MB' },
                                        { key: 'agentPhoto', label: 'Agent Photo', type: 'image', hint: 'JPG, PNG - Max 2MB' },
                                        { key: 'companyPhoto', label: 'Company Photo', type: 'image', hint: 'JPG, PNG - Max 2MB' },
                                        { key: 'identityDocument', label: 'Identity Document', type: 'pdf', hint: 'Max 5MB' },
                                        { key: 'companyRegistration', label: 'Company Registration', type: 'pdf', hint: 'Max 5MB' },
                                        { key: 'resume', label: 'Resume / CV', type: 'pdf', hint: 'Max 5MB' },
                                    ].map((doc) => (
                                        <div key={doc.key} className="space-y-2">
                                            <label className="text-sm font-semibold text-gray-700">{doc.label}</label>
                                            <div className="relative">
                                                <input
                                                    type="file"
                                                    accept={doc.type === 'image' ? ".jpg,.jpeg,.png" : ".pdf"}
                                                    onChange={(e) => handleFileUpload(doc.key, e.target.files[0])}
                                                    className="hidden"
                                                    id={doc.key}
                                                />
                                                <label htmlFor={doc.key} className={`flex items-center justify-center w-full px-4 py-8 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${formData.documents[doc.key] ? 'bg-indigo-50 border-indigo-300 hover:bg-indigo-100' : 'bg-gray-50 border-gray-300 hover:bg-gray-100'
                                                    }`}>
                                                    <div className="text-center">
                                                        <Upload className={`mx-auto h-8 w-8 mb-2 ${formData.documents[doc.key] ? 'text-indigo-600' : 'text-gray-400'}`} />
                                                        <p className="text-sm text-gray-600 truncate max-w-[200px] mx-auto">
                                                            {formData.documents[doc.key] ? formData.documents[doc.key].name : `Click to upload ${doc.type.toUpperCase()}`}
                                                        </p>
                                                        <p className="text-xs text-gray-500 mt-1">
                                                            {formData.documents[doc.key] ? 'File Selected' : doc.hint}
                                                        </p>
                                                    </div>
                                                </label>
                                                {formData.documents[doc.key] && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleFileUpload(doc.key, null)}
                                                        className="absolute top-2 right-2 p-1 bg-red-500 text-white rounded-full hover:bg-red-600 shadow-md"
                                                    >
                                                        <X className="h-4 w-4" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Step 6: Review & Confirm */}
                        {currentStep === 6 && (
                            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
                                <div className="border-b border-gray-100 pb-4">
                                    <h2 className="text-xl font-bold text-gray-900">Review and Confirm</h2>
                                    <p className="text-sm text-gray-500">Please review all details before creating the agent.</p>
                                </div>

                                <div className="bg-gray-50 rounded-xl p-6 border border-gray-200">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                        <div>
                                            <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3">Primary Contact</h4>
                                            <p className="text-lg font-bold text-gray-900">{formData.firstName} {formData.lastName}</p>
                                            <p className="text-gray-600"><span className="font-medium text-gray-500">Email 1:</span> {formData.email}</p>
                                            {formData.email2 && (
                                                <p className="text-gray-600"><span className="font-medium text-gray-500">Email 2:</span> {formData.email2}</p>
                                            )}
                                            {formData.email3 && (
                                                <p className="text-gray-600"><span className="font-medium text-gray-500">Email 3:</span> {formData.email3}</p>
                                            )}
                                            <p className="text-gray-600"><span className="font-medium text-gray-500">Phone 1:</span> {formData.countryCode} {formData.phone}</p>
                                            {formData.alternatePhone && (
                                                <p className="text-gray-600">
                                                    <span className="font-medium text-gray-500">Phone 2:</span> {formData.alternateCountryCode} {formData.alternatePhone}
                                                </p>
                                            )}
                                            {formData.alternatePhone2 && (
                                                <p className="text-gray-600">
                                                    <span className="font-medium text-gray-500">Phone 3:</span> {formData.alternateCountryCode2} {formData.alternatePhone2}
                                                </p>
                                            )}
                                            <p className="text-gray-600 mt-2"><span className="font-medium text-gray-500">Designation:</span> {formData.designation}</p>
                                            <p className="text-gray-600"><span className="font-medium text-gray-500">Qualification:</span> {formData.qualification}</p>
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3">Organization</h4>
                                            <p className="text-lg font-bold text-gray-900">{formData.companyName}</p>
                                            <p className="text-gray-600"><span className="font-medium text-gray-500">Company Type:</span> {formData.companyType}</p>
                                            <p className="text-gray-600"><span className="font-medium text-gray-500">Source:</span> {agentSources.find((source) => source._id === formData.source)?.name || 'N/A'}</p>
                                            <p className="text-gray-600"><span className="font-medium text-gray-500">Partnership:</span> {formData.partnershipType}</p>
                                            <p className="text-gray-600 mt-2"><span className="font-medium text-gray-500">Location:</span> {formData.city}, {formData.state}{formData.country ? `, ${formData.country}` : ''}</p>
                                            {(formData.latitude || formData.longitude) && (
                                                <p className="text-gray-600">
                                                    <span className="font-medium text-gray-500">Coordinates:</span> {formData.latitude || '—'}, {formData.longitude || '—'}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    <div className="mt-6 pt-6 border-t border-gray-200">
                                        <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3">Documents Uploaded</h4>
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                            {Object.entries(formData.documents).map(([key, file]) => (
                                                <div key={key} className={`text-xs p-2 rounded ${file ? 'bg-indigo-100 text-indigo-800' : 'bg-gray-100 text-gray-400'}`}>
                                                    {file ? '✓' : '○'} {key.replace(/([A-Z])/g, ' $1').trim()}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-6 mb-8 flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="bg-indigo-100 p-2 rounded-lg">
                                            <Mail className="text-indigo-600" size={20} />
                                        </div>
                                        <div>
                                            <h3 className="font-semibold text-gray-900">Email Notification</h3>
                                            <p className="text-sm text-gray-500">New agent will receive a mail to create their password</p>
                                        </div>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={sendWelcomeEmail}
                                            onChange={(e) => setSendWelcomeEmail(e.target.checked)}
                                            className="sr-only peer"
                                        />
                                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-indigo-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                                    </label>
                                </div>

                                <div className="flex items-start gap-3 p-4 bg-blue-50 border border-blue-100 rounded-lg">
                                    <AlertCircle className="text-blue-600 mt-0.5" size={20} />
                                    <div className="text-sm text-blue-800">
                                        By clicking "Create Agent", an account will be created {sendWelcomeEmail ? (
                                            <>and login credentials will be sent to <strong>{formData.email}</strong></>
                                        ) : (
                                            <>for <strong>{formData.email}</strong> (No email will be sent)</>
                                        )}.
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Navigation Buttons */}
                        <div className="flex flex-col-reverse sm:flex-row justify-between items-center gap-4 mt-8 pt-6 border-t font-medium">
                            <button
                                type="button"
                                onClick={prevStep}
                                disabled={currentStep === 1 || isSubmitting}
                                className={`w-full sm:w-auto px-8 py-3 rounded-lg transition-all ${currentStep === 1
                                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                                    }`}
                            >
                                Previous
                            </button>
                            <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                                {currentStep < 6 ? (
                                    <button
                                        type="button"
                                        onClick={nextStep}
                                        className="w-full sm:w-auto justify-center px-10 py-3 bg-indigo-600 text-white hover:bg-indigo-700 rounded-lg shadow-lg flex items-center gap-2"
                                    >
                                        Save & Next <ArrowRight size={18} />
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={handleSubmit}
                                        disabled={isSubmitting}
                                        className={`w-full sm:w-auto justify-center px-12 py-3 rounded-lg text-white font-bold shadow-lg flex items-center gap-2 transition-all ${isSubmitting
                                            ? 'bg-gray-400 cursor-not-allowed'
                                            : 'bg-indigo-600 hover:bg-indigo-700'
                                            }`}
                                    >
                                        <Check size={18} />
                                        {isSubmitting ? 'Creating...' : 'Create Agent'}
                                    </button>
                                )}
                            </div>
                        </div>
                    </form>
                </div>
            </div >
        </div >
    );
};

export default AdminCreateAgent;
