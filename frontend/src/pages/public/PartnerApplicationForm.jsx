import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectSettings } from '../../store/slices/settingsSlice';
import {
    Mail, Phone, Send, CheckCircle2, ArrowLeft, X
} from 'lucide-react';
import apiClient from '../../services/apiClient';
import { useToast } from '../../components/ui/toast';
import { validateShortAgentRegistration, validateAgentFile } from '../../utils/validation/agent/agentValidation';

const PartnerApplicationForm = () => {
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
        countryCode: '+91',
        alternateCountryCode: '+91',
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

    const [errors, setErrors] = useState({}); // New error state
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSendingOtp, setIsSendingOtp] = useState(false);
    const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
    const [otp, setOtp] = useState('');
    const [isEmailVerified, setIsEmailVerified] = useState(false);
    const [otpSent, setOtpSent] = useState(false);
    const [countries, setCountries] = useState([]);
    const [isLoadingCountries, setIsLoadingCountries] = useState(false);

    const handleInputChange = (field, value) => {
        // Numeric only validation for phone fields
        if (['phone', 'alternatePhone', 'pincode', 'establishedYear'].includes(field)) {
            const numericValue = value.replace(/[^0-9]/g, '');
            // Limit phone to 10 digits
            if (['phone', 'alternatePhone'].includes(field) && numericValue.length > 10) return;
            // Limit pincode to 6 digits
            if (field === 'pincode' && numericValue.length > 6) return;
            // Limit establishedYear to 4 digits
            if (field === 'establishedYear' && numericValue.length > 4) return;
            setFormData(prev => ({ ...prev, [field]: numericValue }));
        } else if (['firstName', 'lastName', 'qualification', 'designation'].includes(field)) {
            // Alphabets and spaces only for specific fields
            const alphaValue = value.replace(/[^A-Za-z\s]/g, '');
            setFormData(prev => ({ ...prev, [field]: alphaValue }));
        } else {
            setFormData(prev => ({ ...prev, [field]: value }));
        }

        // Clear error when user types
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

    const handleSendOtp = async () => {
        if (!formData.email) {
            toast.error("Please enter an email address first.");
            return;
        }
        setIsSendingOtp(true);
        try {
            const response = await apiClient.post('/inquiry/send-otp', { email: formData.email });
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
            const response = await apiClient.post('/inquiry/verify-otp', { email: formData.email, otp });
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



    const validateForm = () => {
        const { isValid, newErrors } = validateShortAgentRegistration(formData, isEmailVerified);
        setErrors(newErrors);
        return isValid;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (isSubmitting) return;

        if (!validateForm()) {
            toast.error("Please fix the errors in the form.");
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

            // Step 1: Upload documents if any exist
            if (Object.values(formData.documents).some(doc => doc !== null)) {
                const docFormData = new FormData();
                docFormData.append('firstName', formData.firstName);
                docFormData.append('lastName', formData.lastName);
                docFormData.append('tempAgentId', Date.now().toString());

                // Append all documents
                Object.entries(formData.documents).forEach(([key, file]) => {
                    if (file) {
                        docFormData.append(key, file);
                    }
                });

                const uploadResponse = await apiClient.post('/inquiry/upload-agent-documents', docFormData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });

                if (uploadResponse.data?.success) {
                    documentPaths = uploadResponse.data.data.documentPaths;
                    toast.success('Documents uploaded successfully');
                } else {
                    throw new Error('Failed to upload documents');
                }
            }

            // Step 2: Submit application with document paths
            const submissionData = {
                ...formData,
                documents: documentPaths, // Replace file objects with paths
                os,
                browser: navigator.appName || 'Unknown'
            };

            const response = await apiClient.post('/inquiry/partner-application', submissionData);
            if (response.data && response.data.success) {
                toast.success(response.data.message || 'Application submitted successfully!');
                navigate('/application-success', { state: { trackingToken: response.data.data?.trackingToken } });
            } else {
                toast.error(response.data?.message || 'Submission failed.');
            }
        } catch (error) {
            console.error("Submission error:", error);

            // Handle 429 specifically
            if (error.response?.status === 429) {
                const errorMessage = error.response.data?.message || 'You have already submitted recently. Please wait a few minutes before trying again.';
                toast.error(errorMessage, { duration: 6000 });
            } else {
                const msg = error.response?.data?.message || 'Failed to submit application. Please try again.';
                toast.error(msg);
            }
        } finally {
            setIsSubmitting(false);
        }
    };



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




    return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center py-10 px-4">
            <div className="w-full max-w-4xl">
                {/* Header */}
                <div className="mb-8">
                    <button onClick={() => navigate('/')} className="inline-flex items-center text-sm font-medium text-gray-500 hover:text-indigo-600 mb-4 transition-colors group">
                        <ArrowLeft size={16} className="mr-2 group-hover:-translate-x-1 transition-transform" />
                        Back to Home
                    </button>
                    <h1 className="text-3xl font-bold text-gray-900">Partner Application</h1>
                    <p className="text-gray-500 mt-1">Join our network and help students achieve their dreams worldwide.</p>
                </div>

                {/* Form Card */}
                <div className="bg-white rounded-2xl shadow-md border border-gray-100 overflow-hidden">
                    {/* Indigo top accent */}
                    <div className="h-1.5 w-full bg-gradient-to-r from-indigo-500 via-indigo-600 to-violet-600" />
                    <form onSubmit={handleSubmit} className="p-8 md:p-10">
                        <div className="space-y-6">
                            <div className="border-b border-gray-100 pb-4">
                                <h2 className="text-xl font-bold text-gray-900">Agent Registration</h2>
                                <p className="text-sm text-gray-500">Please provide the following details to register as an agent.</p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-gray-700">First Name *</label>
                                    <input type="text" required value={formData.firstName} onChange={(e) => handleInputChange('firstName', e.target.value)}
                                        className={`w-full px-4 py-3 bg-white border ${errors.firstName ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="John" />
                                    {errors.firstName && <p className="text-red-500 text-xs mt-1">{errors.firstName}</p>}
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-gray-700">Last Name *</label>
                                    <input type="text" required value={formData.lastName} onChange={(e) => handleInputChange('lastName', e.target.value)}
                                        className={`w-full px-4 py-3 bg-white border ${errors.lastName ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="Doe" />
                                    {errors.lastName && <p className="text-red-500 text-xs mt-1">{errors.lastName}</p>}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-gray-700">Email Address *</label>
                                    <div className="flex gap-2">
                                        <input type="email" required disabled={isEmailVerified || otpSent} value={formData.email} onChange={(e) => handleInputChange('email', e.target.value)}
                                            className={`flex-1 px-4 py-3 bg-white border ${isEmailVerified ? 'border-emerald-500 bg-emerald-50' : errors.email ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="john@example.com" />
                                        {!isEmailVerified && !otpSent && (
                                            <button type="button" onClick={handleSendOtp} disabled={isSendingOtp || !formData.email}
                                                className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-bold hover:bg-indigo-700 disabled:bg-gray-300 transition-colors">
                                                {isSendingOtp ? 'Sending...' : 'Verify'}
                                            </button>
                                        )}
                                        {isEmailVerified && (
                                            <div className="flex items-center text-indigo-600 text-sm font-bold">
                                                <CheckCircle2 size={16} className="mr-1" /> Verified
                                            </div>
                                        )}
                                    </div>
                                    {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}
                                    {errors.emailVerified && <p className="text-red-500 text-xs mt-1">{errors.emailVerified}</p>}
                                </div>
                                {otpSent && !isEmailVerified && (
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-semibold text-gray-700">Verification Code *</label>
                                        <div className="flex gap-2">
                                            <input type="text" maxLength="6" value={otp} onChange={(e) => setOtp(e.target.value)}
                                                className="flex-1 px-4 py-3 bg-white border border-indigo-400 rounded-lg focus:ring-2 focus:ring-indigo-500/20 text-gray-900 outline-none" placeholder="123456" />
                                            <button type="button" onClick={handleVerifyOtp} disabled={isVerifyingOtp || otp.length < 6}
                                                className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-bold hover:bg-indigo-700 disabled:bg-gray-300">
                                                {isVerifyingOtp ? '...' : 'OK'}
                                            </button>
                                            <button type="button" onClick={() => { setOtpSent(false); setOtp(''); }}
                                                className="text-[10px] text-gray-500 hover:text-indigo-600 font-bold underline">
                                                Resend
                                            </button>
                                        </div>
                                    </div>
                                )}
                                <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-gray-700">Phone Number *</label>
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
                                        <input type="tel" required value={formData.phone} onChange={(e) => handleInputChange('phone', e.target.value)}
                                            className={`flex-1 px-4 py-3 bg-white border ${errors.phone ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="00000 00000" />
                                    </div>
                                    {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone}</p>}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-sm font-semibold text-gray-700">Legal Company Name *</label>
                                <input type="text" required value={formData.companyName} onChange={(e) => handleInputChange('companyName', e.target.value)}
                                    className={`w-full px-4 py-3 bg-white border ${errors.companyName ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="Enter company name" />
                                {errors.companyName && <p className="text-red-500 text-xs mt-1">{errors.companyName}</p>}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-gray-700">City *</label>
                                    <input type="text" required value={formData.city} onChange={(e) => handleInputChange('city', e.target.value)}
                                        className={`w-full px-4 py-3 bg-white border ${errors.city ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="City" />
                                    {errors.city && <p className="text-red-500 text-xs mt-1">{errors.city}</p>}
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-gray-700">State *</label>
                                    <select required value={formData.state} onChange={(e) => handleInputChange('state', e.target.value)}
                                        className={`w-full px-4 py-3 bg-white border ${errors.state ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none`}>
                                        <option value="">Select State</option>
                                        {states.map(s => <option key={s} value={s}>{s}</option>)}
                                    </select>
                                    {errors.state && <p className="text-red-500 text-xs mt-1">{errors.state}</p>}
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-gray-700">PIN Code *</label>
                                    <input type="text" required maxLength="6" value={formData.pincode} onChange={(e) => handleInputChange('pincode', e.target.value)}
                                        className={`w-full px-4 py-3 bg-white border ${errors.pincode ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none transition-all`} placeholder="123456" />
                                    {errors.pincode && <p className="text-red-500 text-xs mt-1">{errors.pincode}</p>}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-sm font-semibold text-gray-700">Country *</label>
                                <select required value={formData.country} onChange={(e) => handleInputChange('country', e.target.value)}
                                    className="w-full px-4 py-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-gray-900 outline-none">
                                    <option value="India">India</option>
                                    {countries.map((c, i) => (
                                        <option key={`country-${i}`} value={c.name}>{c.name}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="space-y-3 pt-4 border-t border-gray-100">
                                <label className="flex items-start cursor-pointer group">
                                    <input type="checkbox" required checked={formData.termsAccepted} onChange={(e) => handleInputChange('termsAccepted', e.target.checked)} className="mt-1 mr-3 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500" />
                                    <span className="text-sm text-gray-600">
                                        I agree to the <Link to="/terms" className="text-indigo-600 font-semibold hover:underline">Terms & Conditions</Link> and certify all info is correct.
                                    </span>
                                </label>

                                <label className="flex items-start cursor-pointer group">
                                    <input type="checkbox" required checked={formData.dataConsent} onChange={(e) => handleInputChange('dataConsent', e.target.checked)} className="mt-1 mr-3 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500" />
                                    <span className="text-sm text-gray-600">
                                        I consent to processing my professional data for evaluation.
                                    </span>
                                </label>
                            </div>

                            <div className="flex justify-center md:justify-end mt-8">
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className={`px-10 py-3.5 rounded-xl font-bold shadow-md transition-all flex items-center gap-2 ${isSubmitting
                                        ? 'bg-gray-100 text-gray-400 cursor-not-allowed border border-gray-200'
                                        : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200 hover:-translate-y-0.5 active:translate-y-0'
                                        }`}>
                                    {isSubmitting
                                        ? <><div className="w-4 h-4 border-2 border-gray-300 border-t-gray-500 rounded-full animate-spin" /> Submitting...</>
                                        : <><Send size={16} /> Submit Application</>}
                                </button>
                            </div>
                        </div>

                    </form>
                </div>

                {/* Simplified Footer */}
                <div className="mt-12 text-center text-gray-400 text-[10px] font-bold uppercase tracking-widest">
                    &copy; {new Date().getFullYear()} {settings.platform_name || ''} Global CRM &bull; SECURE PORTAL
                </div>
            </div>
        </div>
    );
};

export default PartnerApplicationForm;
