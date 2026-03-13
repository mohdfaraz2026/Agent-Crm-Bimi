import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectSettings } from '../../store/slices/settingsSlice';
import {
    User, Building, Mail, Phone, Globe, FileText,
    AlertCircle, Briefcase, GraduationCap, Award,
    Calendar, Target, Send, ChevronRight, ChevronLeft,
    CheckCircle2, ArrowLeft, ShieldCheck, MapPin, Users,
    Upload, X
} from 'lucide-react';
import apiClient from '../../services/apiClient';
import { useToast } from '../../components/ui/toast';
import { validateCounsellorStep, validateCounsellorFile } from '../../utils/validation/counsellor/counsellorValidation';

const CounsellorApplicationForm = () => {
    const navigate = useNavigate();
    const toast = useToast();
    const settings = useSelector(selectSettings);
    const [formData, setFormData] = useState({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        alternatePhone: '',
        companyName: '',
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
        termsAccepted: false,
        dataConsent: false,
        countryCode: '+1',
        alternateCountryCode: '+1',
        latitude: '',
        longitude: '',
        // Document uploads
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
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSendingOtp, setIsSendingOtp] = useState(false);
    const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
    const [otp, setOtp] = useState('');
    const [isEmailVerified, setIsEmailVerified] = useState(false);
    const [otpSent, setOtpSent] = useState(false);
    const [countries, setCountries] = useState([]);
    const [isLoadingCountries, setIsLoadingCountries] = useState(false);

    const totalSteps = 6;

    const handleInputChange = (field, value) => {
        if (['phone', 'alternatePhone', 'pincode', 'establishedYear'].includes(field)) {
            const numericValue = value.replace(/[^0-9]/g, '');
            if (['phone', 'alternatePhone'].includes(field) && numericValue.length > 15) return;
            if (field === 'pincode' && numericValue.length > 10) return;
            if (field === 'establishedYear' && numericValue.length > 4) return;
            setFormData(prev => ({ ...prev, [field]: numericValue }));
        } else if (['firstName', 'lastName', 'qualification', 'designation'].includes(field)) {
            const alphaValue = value.replace(/[^A-Za-z\s]/g, '');
            setFormData(prev => ({ ...prev, [field]: alphaValue }));
        } else {
            setFormData(prev => ({ ...prev, [field]: value }));
        }

        if (errors[field]) {
            setErrors(prev => ({ ...prev, [field]: null }));
        }
    };

    const handleFileUpload = (fieldName, file) => {
        if (!file) {
            setFormData(prev => ({
                ...prev,
                documents: { ...prev.documents, [fieldName]: null }
            }));
            return;
        }

        const { isValid, error } = validateCounsellorFile(fieldName, file);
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

    const handleSendOtp = async () => {
        if (!formData.email) {
            toast.error("Please enter an email address first.");
            return;
        }
        setIsSendingOtp(true);
        try {
            const response = await apiClient.post('/inquiry/send-otp', {
                email: formData.email,
                role: 'COUNSELLOR'
            });
            if (response.data?.success) {
                toast.success("Verification code sent to your email.");
                setOtpSent(true);
            } else {
                toast.error(response.data?.message || "Failed to send code.");
            }
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to send verification code.");
        } finally {
            setIsSendingOtp(false);
        }
    };

    const handleVerifyOtp = async () => {
        if (!otp) {
            toast.error("Please enter the verification code.");
            return;
        }
        setIsVerifyingOtp(true);
        try {
            const response = await apiClient.post('/inquiry/verify-otp', {
                email: formData.email,
                otp,
                role: 'COUNSELLOR'
            });
            if (response.data?.success) {
                toast.success("Email verified successfully!");
                setIsEmailVerified(true);
            } else {
                toast.error(response.data?.message || "Invalid code.");
            }
        } catch (error) {
            toast.error(error.response?.data?.message || "Verification failed.");
        } finally {
            setIsVerifyingOtp(false);
        }
    };

    const handleArrayChange = (field, value, checked) => {
        setFormData(prev => ({
            ...prev,
            [field]: checked
                ? [...prev[field], value]
                : prev[field].filter(item => item !== value)
        }));
        if (errors[field]) {
            setErrors(prev => ({ ...prev, [field]: null }));
        }
    };

    const validateStep = (step) => {
        const { isValid, newErrors } = validateCounsellorStep(step, formData, {
            isAdmin: false,
            isEmailVerified
        });

        if (!isValid) {
            setErrors(newErrors);
        } else {
            setErrors({});
        }

        return { isValid, newErrors };
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (currentStep !== totalSteps) {
            nextStep();
            return;
        }

        if (isSubmitting) return;

        const { isValid, newErrors } = validateStep(6);
        if (!isValid) {
            const missingFields = Object.values(newErrors);
            toast.error(missingFields[0] || "Please accept terms and conditions");
            return;
        }

        if (!isEmailVerified) {
            toast.error("Please verify your email before submitting.");
            return;
        }
        setIsSubmitting(true);

        const userAgent = window.navigator.userAgent;
        let os = "Unknown OS";
        if (userAgent.indexOf("Windows") !== -1) os = "Windows";
        if (userAgent.indexOf("Mac") !== -1) os = "MacOS";
        if (userAgent.indexOf("Linux") !== -1) os = "Linux";

        try {
            let documentPaths = {};

            if (Object.values(formData.documents).some(doc => doc !== null)) {
                const docFormData = new FormData();
                docFormData.append('firstName', formData.firstName);
                docFormData.append('lastName', formData.lastName);
                docFormData.append('tempId', Date.now().toString());
                docFormData.append('role', 'COUNSELLOR');

                Object.entries(formData.documents).forEach(([key, file]) => {
                    if (file) {
                        docFormData.append(key, file);
                    }
                });

                const uploadResponse = await apiClient.post('/inquiry/upload-documents', docFormData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });

                if (uploadResponse.data?.success) {
                    documentPaths = uploadResponse.data.data.documentPaths;
                } else {
                    throw new Error('Failed to upload documents');
                }
            }

            const submissionData = {
                ...formData,
                documents: documentPaths,
                os,
                browser: navigator.userAgent || 'Unknown',
                role: 'COUNSELLOR'
            };

            const response = await apiClient.post('/inquiry/partner-application', submissionData);
            if (response.data && response.data.success) {
                toast.success('Application submitted successfully!');
                navigate('/counsellor-registration-success');
            } else {
                toast.error(response.data?.message || 'Submission failed.');
            }
        } catch (error) {
            console.error("Submission error:", error);
            if (error.response?.status === 429) {
                toast.error(error.response.data?.message || 'You have already submitted recently.');
            } else {
                toast.error(error.response?.data?.message || 'Failed to submit application.');
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    const nextStep = () => {
        const { isValid, newErrors } = validateStep(currentStep);

        if (isValid) {
            setCurrentStep(currentStep + 1);
        } else {
            const missingFields = Object.values(newErrors);
            toast.error(missingFields[0]);
        }
    };

    const prevStep = () => { if (currentStep > 1) setCurrentStep(currentStep - 1); };

    useEffect(() => {
        window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
    }, [currentStep]);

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
        fetchCountries();
    }, []);

    const states = [
        'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat',
        'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra',
        'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim',
        'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'
    ];

    const specializationOptions = [
        'Academic Counseling', 'Career Guidance', 'Medical Admissions', 'Engineering Admissions',
        'Management Courses', 'Scholarship Assistance', 'Visa Guidance', 'Language Training',
        'Psychometric Testing', 'Study Abroad', 'NEET/JEE Counseling', 'Psychological Counseling'
    ];

    const servicesOptions = [
        'One-on-One Counseling', 'Group Workshops', 'Profile Building', 'Course Selection',
        'University Shortlisting', 'Application Review', 'Financial Aid Guidance', 'SOP Writing',
        'Interview Preparation', 'Post-Admission Support', 'Parental Counseling'
    ];

    const steps = [
        { id: 1, title: 'Personal', icon: User },
        { id: 2, title: 'Organization', icon: Building },
        { id: 3, title: 'Expertise', icon: Target },
        { id: 4, title: 'Collaboration', icon: Award },
        { id: 5, title: 'Documents', icon: FileText },
        { id: 6, title: 'Review', icon: CheckCircle2 }
    ];

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col items-center py-10 px-4">
            <div className="w-full max-w-4xl">
                <div className="mb-8">
                    <button onClick={() => navigate('/')} className="inline-flex items-center text-sm font-medium text-gray-500 hover:text-violet-600 mb-4 transition-colors group">
                        <ArrowLeft size={16} className="mr-2 group-hover:-translate-x-1 transition-transform" />
                        Back to Selection
                    </button>
                    <h1 className="text-3xl font-bold text-gray-900">Join as a Counsellor</h1>
                    <p className="text-gray-500 mt-1">Empower students with expert guidance and academic resources.</p>
                </div>

                {/* Stepper */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6 overflow-x-auto">
                    <div className="flex items-center justify-between relative min-w-[600px]">
                        <div className="absolute top-1/2 left-0 w-full h-0.5 bg-gray-100 -translate-y-1/2 z-0" />
                        <div
                            className="absolute top-1/2 left-0 h-0.5 bg-violet-500 -translate-y-1/2 z-0 transition-all duration-500"
                            style={{ width: `${((currentStep - 1) / (totalSteps - 1)) * 100}% ` }}
                        />

                        {steps.map((step) => {
                            const StepIcon = step.icon;
                            return (
                                <div key={step.id} className="relative z-10 flex flex-col items-center">
                                    <div className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all duration-300 ${currentStep === step.id ? 'bg-violet-600 border-violet-600 text-white shadow-lg' :
                                        currentStep > step.id ? 'bg-violet-500 border-violet-500 text-white' : 'bg-white border-gray-200 text-gray-400'
                                        }`}>
                                        {currentStep > step.id ? <CheckCircle2 size={20} /> : <StepIcon size={18} />}
                                    </div>
                                    <span className={`absolute -bottom-6 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${currentStep === step.id ? 'text-violet-600' : 'text-gray-400'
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
                    <form onSubmit={handleSubmit} className="p-8 md:p-10">
                        {currentStep === 1 && (
                            <div className="space-y-6">
                                <div className="border-b border-gray-100 pb-4">
                                    <h2 className="text-xl font-bold text-gray-900">Personal Information</h2>
                                    <p className="text-sm text-gray-500">How should we contact you?</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">First Name *</label>
                                        <input type="text" required value={formData.firstName} onChange={(e) => handleInputChange('firstName', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.firstName ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 text-gray-900 outline-none`} placeholder="John" />
                                        {errors.firstName && <p className="text-red-500 text-xs mt-1">{errors.firstName}</p>}
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Last Name *</label>
                                        <input type="text" required value={formData.lastName} onChange={(e) => handleInputChange('lastName', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.lastName ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 text-gray-900 outline-none`} placeholder="Doe" />
                                        {errors.lastName && <p className="text-red-500 text-xs mt-1">{errors.lastName}</p>}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Email Address *</label>
                                        <div className="flex gap-2">
                                            <input type="email" required disabled={isEmailVerified || otpSent} value={formData.email} onChange={(e) => handleInputChange('email', e.target.value)}
                                                className={`flex-1 px-4 py-3 bg-white border ${isEmailVerified ? 'border-violet-500 bg-violet-50' : errors.email ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 text-gray-900 outline-none`} placeholder="john@example.com" />
                                            {!isEmailVerified && !otpSent && (
                                                <button type="button" onClick={handleSendOtp} disabled={isSendingOtp || !formData.email}
                                                    className="px-4 py-2 bg-violet-600 text-white rounded-lg text-sm font-bold hover:bg-violet-700 disabled:bg-gray-300 transition-colors">
                                                    {isSendingOtp ? '...' : 'Verify'}
                                                </button>
                                            )}
                                        </div>
                                        {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}
                                        {errors.emailVerified && <p className="text-red-500 text-xs mt-1">{errors.emailVerified}</p>}
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Phone Number *</label>
                                        <div className="flex gap-2">
                                            <select value={formData.countryCode} onChange={(e) => handleInputChange('countryCode', e.target.value)} className="w-24 px-2 py-3 bg-white border border-gray-300 rounded-lg text-sm outline-none">
                                                {countries.map((c, i) => <option key={i} value={`+${c.phone[0]}`}>{c.code} (+{c.phone[0]})</option>)}
                                                {countries.length === 0 && <option value="+1">US (+1)</option>}
                                            </select>
                                            <input type="tel" required value={formData.phone} onChange={(e) => handleInputChange('phone', e.target.value)}
                                                className={`flex-1 px-4 py-3 bg-white border ${errors.phone ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 text-gray-900 outline-none`} placeholder="00000 00000" />
                                        </div>
                                        {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone}</p>}
                                    </div>
                                </div>

                                {otpSent && !isEmailVerified && (
                                    <div className="space-y-1.5 bg-violet-50 p-4 rounded-lg border border-violet-100">
                                        <label className="text-sm font-semibold text-violet-900">Verification Code *</label>
                                        <div className="flex gap-2">
                                            <input type="text" maxLength="6" value={otp} onChange={(e) => setOtp(e.target.value)}
                                                className="flex-1 px-4 py-3 bg-white border border-violet-300 rounded-lg focus:ring-2 focus:ring-violet-500/20 text-gray-900 outline-none" placeholder="123456" />
                                            <button type="button" onClick={handleVerifyOtp} disabled={isVerifyingOtp || otp.length < 6}
                                                className="px-6 py-2 bg-violet-600 text-white rounded-lg text-sm font-bold hover:bg-violet-700 disabled:bg-gray-300 transition-colors">
                                                {isVerifyingOtp ? '...' : 'Verify OTP'}
                                            </button>
                                        </div>
                                    </div>
                                )}

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Highest Qualification *</label>
                                        <input type="text" required value={formData.qualification} onChange={(e) => handleInputChange('qualification', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.qualification ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 text-gray-900 outline-none`} placeholder="e.g. Masters in Psychology" />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Years of Experience *</label>
                                        <select required value={formData.experience} onChange={(e) => handleInputChange('experience', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.experience ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 text-gray-900 outline-none`}>
                                            <option value="">Select experience</option>
                                            <option value="Fresher">Fresher</option>
                                            <option value="1-3 years">1-3 years</option>
                                            <option value="4-7 years">4-7 years</option>
                                            <option value="8-12 years">8-12 years</option>
                                            <option value="12+ years">12+ years</option>
                                        </select>
                                    </div>
                                </div>
                            </div>
                        )}

                        {currentStep === 2 && (
                            <div className="space-y-6">
                                <div className="border-b border-gray-100 pb-4">
                                    <h2 className="text-xl font-bold text-gray-900">Organization Details</h2>
                                    <p className="text-sm text-gray-500">Information about your current work or agency.</p>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-gray-700">Organization Name *</label>
                                    <input type="text" required value={formData.companyName} onChange={(e) => handleInputChange('companyName', e.target.value)}
                                        className={`w-full px-4 py-3 bg-white border ${errors.companyName ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 text-gray-900 outline-none`} placeholder="Self-employed or Agency Name" />
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Entity Type *</label>
                                        <select required value={formData.companyType} onChange={(e) => handleInputChange('companyType', e.target.value)}
                                            className={`w-full px-4 py-3 bg-white border ${errors.companyType ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 text-gray-900 outline-none`}>
                                            <option value="">Select type</option>
                                            <option value="Individual">Individual / Freelancer</option>
                                            <option value="Private Limited">Private Limited</option>
                                            <option value="Proprietorship">Proprietorship</option>
                                            <option value="NGO/Trust">NGO / Trust</option>
                                        </select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Year Established</label>
                                        <input type="number" value={formData.establishedYear} onChange={(e) => handleInputChange('establishedYear', e.target.value)}
                                            className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 text-gray-900 outline-none" placeholder="e.g. 2015" />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-gray-700">Professional Address *</label>
                                    <textarea required rows={2} value={formData.address} onChange={(e) => handleInputChange('address', e.target.value)}
                                        className={`w-full px-4 py-3 bg-white border ${errors.address ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 text-gray-900 outline-none resize-none`} placeholder="Complete office address" />
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">City *</label>
                                        <input type="text" required value={formData.city} onChange={(e) => handleInputChange('city', e.target.value)} className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg outline-none" />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">State *</label>
                                        <select required value={formData.state} onChange={(e) => handleInputChange('state', e.target.value)} className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg outline-none">
                                            <option value="">Select State</option>
                                            {states.map(s => <option key={s} value={s}>{s}</option>)}
                                        </select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">PIN Code *</label>
                                        <input type="text" required value={formData.pincode} onChange={(e) => handleInputChange('pincode', e.target.value)} className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg outline-none" />
                                    </div>
                                </div>
                            </div>
                        )}

                        {currentStep === 3 && (
                            <div className="space-y-6">
                                <div className="border-b border-gray-100 pb-4">
                                    <h2 className="text-xl font-bold text-gray-900">Expertise & Reach</h2>
                                    <p className="text-sm text-gray-500">What is your niche and operational scale?</p>
                                </div>

                                <div className="space-y-3">
                                    <label className="text-sm font-semibold text-gray-700">Areas of Specialization *</label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                        {specializationOptions.map(opt => (
                                            <label key={opt} className={`flex items-center p-2.5 rounded-lg border transition-all cursor-pointer ${formData.specialization.includes(opt) ? 'bg-violet-50 border-violet-400' : 'bg-gray-50 border-gray-200 hover:border-gray-300'}`}>
                                                <input type="checkbox" checked={formData.specialization.includes(opt)} onChange={(e) => handleArrayChange('specialization', opt, e.target.checked)} className="hidden" />
                                                <div className={`w-4 h-4 rounded border flex items-center justify-center mr-2.5 ${formData.specialization.includes(opt) ? 'bg-violet-600 border-violet-600 text-white' : 'bg-white border-gray-300'}`}>
                                                    {formData.specialization.includes(opt) && <CheckCircle2 size={12} />}
                                                </div>
                                                <span className="text-[12px] font-medium">{opt}</span>
                                            </label>
                                        ))}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Current Student Base *</label>
                                        <select required value={formData.currentStudents} onChange={(e) => handleInputChange('currentStudents', e.target.value)} className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg outline-none">
                                            <option value="">Select base</option>
                                            <option value="0-20">0-20 students/year</option>
                                            <option value="21-50">21-50 students/year</option>
                                            <option value="51-100">51-100 students/year</option>
                                            <option value="100+">100+ students/year</option>
                                        </select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Support Team size *</label>
                                        <select required value={formData.teamSize} onChange={(e) => handleInputChange('teamSize', e.target.value)} className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg outline-none">
                                            <option value="">Select size</option>
                                            <option value="Solo">Solo Practitioner</option>
                                            <option value="2-5">2-5 members</option>
                                            <option value="6-15">6-15 members</option>
                                            <option value="15+">15+ members</option>
                                        </select>
                                    </div>
                                </div>
                            </div>
                        )}

                        {currentStep === 4 && (
                            <div className="space-y-6">
                                <div className="border-b border-gray-100 pb-4">
                                    <h2 className="text-xl font-bold text-gray-900">Collaboration Intent</h2>
                                    <p className="text-sm text-gray-500">How do you wish to work with us?</p>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-gray-700">Collaboration Type *</label>
                                    <select required value={formData.partnershipType} onChange={(e) => handleInputChange('partnershipType', e.target.value)} className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg outline-none">
                                        <option value="">Select type</option>
                                        <option value="Full-time Associate">Full-time Associate</option>
                                        <option value="Part-time Consultant">Part-time Consultant</option>
                                        <option value="Referral Partner">Referral Partner</option>
                                    </select>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-gray-700">Why do you want to join us? *</label>
                                    <textarea required rows={4} value={formData.whyPartner} onChange={(e) => handleInputChange('whyPartner', e.target.value)}
                                        className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 text-gray-900 outline-none resize-none" placeholder="Tell us about your motivation and how we can grow together." />
                                </div>
                            </div>
                        )}

                        {currentStep === 5 && (
                            <div className="space-y-6">
                                <div className="border-b border-gray-100 pb-4">
                                    <h2 className="text-xl font-bold text-gray-900">Verified Documents</h2>
                                    <p className="text-sm text-gray-500">Upload professional credentials for verification.</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    {/* Document inputs */}
                                    <div className="space-y-2">
                                        <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                                            ID Proof (Aadhar/PAN/Passport) *
                                        </label>
                                        <div className={`relative border-2 border-dashed rounded-xl p-4 transition-all ${formData.documents.idProof ? 'border-violet-500 bg-violet-50' : 'border-gray-300 hover:border-violet-400'}`}>
                                            <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => handleFileUpload('idProof', e.target.files[0])} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" />
                                            <div className="flex items-center gap-3">
                                                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${formData.documents.idProof ? 'bg-violet-600 text-white' : 'bg-gray-100 text-gray-400'}`}>
                                                    <Upload size={20} />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-medium truncate">{formData.documents.idProof ? formData.documents.idProof.name : 'Choose file or drag here'}</p>
                                                    <p className="text-[10px] text-gray-500">PDF, JPG, PNG (Max 5MB)</p>
                                                </div>
                                                {formData.documents.idProof && <CheckCircle2 className="text-violet-600" size={18} />}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <label className="text-sm font-semibold text-gray-700">Educational Certificate / Resume *</label>
                                        <div className={`relative border-2 border-dashed rounded-xl p-4 transition-all ${formData.documents.resume ? 'border-violet-500 bg-violet-50' : 'border-gray-300 hover:border-violet-400'}`}>
                                            <input type="file" accept=".pdf" onChange={(e) => handleFileUpload('resume', e.target.files[0])} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" />
                                            <div className="flex items-center gap-3">
                                                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${formData.documents.resume ? 'bg-violet-600 text-white' : 'bg-gray-100 text-gray-400'}`}>
                                                    <Upload size={20} />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-medium truncate">{formData.documents.resume ? formData.documents.resume.name : 'Upload Professional Resume'}</p>
                                                    <p className="text-[10px] text-gray-500">PDF Only (Max 5MB)</p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <label className="text-sm font-semibold text-gray-700">Passport Photo *</label>
                                        <div className={`relative border-2 border-dashed rounded-xl p-4 transition-all ${formData.documents.agentPhoto ? 'border-violet-500 bg-violet-50' : 'border-gray-300 hover:border-violet-400'}`}>
                                            <input type="file" accept=".jpg,.jpeg,.png" onChange={(e) => handleFileUpload('agentPhoto', e.target.files[0])} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" />
                                            <div className="flex items-center gap-3">
                                                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${formData.documents.agentPhoto ? 'bg-violet-600 text-white' : 'bg-gray-100 text-gray-400'}`}>
                                                    <Upload size={20} />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-medium truncate">{formData.documents.agentPhoto ? formData.documents.agentPhoto.name : 'Upload Photo'}</p>
                                                    <p className="text-[10px] text-gray-500">JPG, PNG (Max 2MB)</p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <label className="text-sm font-semibold text-gray-700">Certification/Office Photo *</label>
                                        <div className={`relative border-2 border-dashed rounded-xl p-4 transition-all ${formData.documents.companyPhoto ? 'border-violet-500 bg-violet-50' : 'border-gray-300 hover:border-violet-400'}`}>
                                            <input type="file" accept=".jpg,.jpeg,.png" onChange={(e) => handleFileUpload('companyPhoto', e.target.files[0])} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" />
                                            <div className="flex items-center gap-3">
                                                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${formData.documents.companyPhoto ? 'bg-violet-600 text-white' : 'bg-gray-100 text-gray-400'}`}>
                                                    <Upload size={20} />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-medium truncate">{formData.documents.companyPhoto ? formData.documents.companyPhoto.name : 'Upload Identity/Office Photo'}</p>
                                                    <p className="text-[10px] text-gray-500">JPG, PNG (Max 2MB)</p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {currentStep === 6 && (
                            <div className="space-y-8 animate-in fade-in zoom-in-95 duration-500">
                                <div className="text-center">
                                    <div className="inline-flex items-center justify-center w-20 h-20 bg-violet-100 text-violet-600 rounded-full mb-4">
                                        <ShieldCheck size={40} />
                                    </div>
                                    <h2 className="text-2xl font-bold text-gray-900">Review & Submit</h2>
                                    <p className="text-gray-500">Almost there! Please review your details and accept terms.</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                                        <p className="text-[10px] font-bold text-gray-400 uppercase mb-2">Personal Summary</p>
                                        <p className="text-sm font-bold text-gray-900">{formData.firstName} {formData.lastName}</p>
                                        <p className="text-xs text-gray-600">{formData.email} • {formData.phone}</p>
                                        <p className="text-xs text-gray-600 mt-1">{formData.qualification} • {formData.experience} Experience</p>
                                    </div>
                                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                                        <p className="text-[10px] font-bold text-gray-400 uppercase mb-2">Organization</p>
                                        <p className="text-sm font-bold text-gray-900">{formData.companyName}</p>
                                        <p className="text-xs text-gray-600">{formData.city}, {formData.state}</p>
                                        <p className="text-xs text-gray-600 mt-1">{formData.partnershipType}</p>
                                    </div>
                                </div>

                                <div className="space-y-4 pt-4 border-t border-gray-100">
                                    <label className="flex items-start gap-3 cursor-pointer group">
                                        <div className="relative flex items-center justify-center mt-1">
                                            <input type="checkbox" checked={formData.termsAccepted} onChange={(e) => handleInputChange('termsAccepted', e.target.checked)} className="peer h-5 w-5 cursor-pointer appearance-none rounded border border-gray-300 transition-all checked:bg-violet-600 checked:border-violet-600" />
                                            <CheckCircle2 className="absolute text-white opacity-0 peer-checked:opacity-100 transition-opacity" size={12} />
                                        </div>
                                        <span className="text-sm text-gray-600 leading-tight group-hover:text-gray-900">
                                            I agree to the <Link to="/terms" className="text-violet-600 font-bold hover:underline">Terms of Service</Link> and <Link to="/privacy" className="text-violet-600 font-bold hover:underline">Privacy Policy</Link>. *
                                        </span>
                                    </label>

                                    <label className="flex items-start gap-3 cursor-pointer group">
                                        <div className="relative flex items-center justify-center mt-1">
                                            <input type="checkbox" checked={formData.dataConsent} onChange={(e) => handleInputChange('dataConsent', e.target.checked)} className="peer h-5 w-5 cursor-pointer appearance-none rounded border border-gray-300 transition-all checked:bg-violet-600 checked:border-violet-600" />
                                            <CheckCircle2 className="absolute text-white opacity-0 peer-checked:opacity-100 transition-opacity" size={12} />
                                        </div>
                                        <span className="text-sm text-gray-600 leading-tight group-hover:text-gray-900">
                                            I consent to the processing of my personal data for the purpose of this application. *
                                        </span>
                                    </label>
                                </div>
                            </div>
                        )}

                        {/* Footer Buttons */}
                        <div className="flex items-center justify-between mt-10 pt-6 border-t border-gray-100">
                            {currentStep > 1 ? (
                                <button type="button" onClick={prevStep} className="flex items-center text-sm font-bold text-gray-500 hover:text-gray-900 transition-colors">
                                    <ChevronLeft size={20} className="mr-1" /> Previous
                                </button>
                            ) : <div />}

                            <div className="flex gap-4">
                                {currentStep < totalSteps ? (
                                    <button type="button" onClick={nextStep}
                                        className="px-8 py-3 bg-violet-600 text-white rounded-xl font-bold hover:bg-violet-700 shadow-lg shadow-violet-200 transition-all flex items-center">
                                        Next Block <ChevronRight size={20} className="ml-2" />
                                    </button>
                                ) : (
                                    <button type="submit" disabled={isSubmitting}
                                        className="px-10 py-3 bg-violet-600 text-white rounded-xl font-bold hover:bg-violet-700 shadow-lg shadow-violet-200 transition-all flex items-center disabled:bg-gray-400">
                                        {isSubmitting ? 'Processing...' : 'Submit Final Application'}
                                        {!isSubmitting && <Send size={18} className="ml-2" />}
                                    </button>
                                )}
                            </div>
                        </div>
                    </form>
                </div>

                <div className="mt-8 text-center bg-violet-50 rounded-xl p-6 border border-violet-100">
                    <p className="text-sm text-gray-600">
                        Already have an account? <Link to="/login" className="text-violet-600 font-bold hover:underline">Login here</Link>
                    </p>
                </div>
            </div>
        </div>
    );
};

export default CounsellorApplicationForm;
