import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { selectSettings } from '../../store/slices/settingsSlice';
import {
    loginStart,
    loginSuccess,
    loginFailure,
} from '../../store/slices/authSlice';
import authService from '../../services/authService';
import {
    Mail, Phone, Send, CheckCircle2, ArrowLeft, Building2, Globe, MapPin,
    ShieldCheck, UserCircle, Home, Lock, ChevronRight, LogIn, UserPlus
} from 'lucide-react';
import apiClient from '../../services/apiClient';
import { useToast } from '../../components/ui/toast';
import { validateShortAgentRegistration, validateAgentFile } from '../../utils/validation/agent/agentValidation';
import { ROLES } from '../../utils/constants';

const PartnerApplicationForm = () => {
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const toast = useToast();
    const settings = useSelector(selectSettings);
    const { loading: loginLoading, error: loginError } = useSelector((state) => state.auth);

    // SEO and OG Tags (Dynamic)
    useEffect(() => {
        const fetchSEO = async () => {
            try {
                const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/seo/public/agent-page`);
                const result = await response.json();
                
                if (result.success && result.data) {
                    const { title, description, ogImage } = result.data;
                    const publicOrigin = (window.location.origin || '').replace(/\/$/, '');
                    const currentUrl = publicOrigin + window.location.pathname + window.location.search;
                    const finalOgImage = ogImage?.startsWith('http') ? ogImage : `${publicOrigin}${ogImage}`;

                    // Set Title
                    document.title = title;

                    // Helper to set or update meta tags
                    const setMetaTag = (property, content, attr = 'property') => {
                        let element = document.querySelector(`meta[${attr}="${property}"]`);
                        if (!element) {
                            element = document.createElement('meta');
                            element.setAttribute(attr, property);
                            document.head.appendChild(element);
                        }
                        element.setAttribute('content', content || '');
                    };

                    setMetaTag('description', description, 'name');
                    
                    let canonical = document.querySelector('link[rel="canonical"]');
                    if (!canonical) {
                        canonical = document.createElement('link');
                        canonical.setAttribute('rel', 'canonical');
                        document.head.appendChild(canonical);
                    }
                    canonical.setAttribute('href', currentUrl);

                    setMetaTag('og:title', title);
                    setMetaTag('og:description', description);
                    setMetaTag('og:image', finalOgImage);
                    setMetaTag('og:image:secure_url', finalOgImage);
                    setMetaTag('og:url', currentUrl);
                    setMetaTag('og:type', 'website');
                    
                    setMetaTag('twitter:card', 'summary_large_image', 'name');
                    setMetaTag('twitter:title', title, 'name');
                    setMetaTag('twitter:description', description, 'name');
                    setMetaTag('twitter:image', finalOgImage, 'name');
                }
            } catch (error) {
                console.error("Failed to fetch SEO for Agent Page:", error);
            }
        };

        fetchSEO();

        return () => {
            document.title = settings?.platform_name || '';
        };
    }, [settings?.platform_name]);

    const [isLoginPage, setIsLoginPage] = useState(false);
    const [loginData, setLoginData] = useState({ email: '', password: '', role: ROLES.AGENT });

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

    const [errors, setErrors] = useState({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSendingOtp, setIsSendingOtp] = useState(false);
    const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
    const [otp, setOtp] = useState('');
    const [isEmailVerified, setIsEmailVerified] = useState(false);
    const [otpSent, setOtpSent] = useState(false);
    const [countries, setCountries] = useState([]);
    const [isLoadingCountries, setIsLoadingCountries] = useState(false);

    const handleBack = () => {
        window.location.href = 'https://bimi.edu.kg/';
    };

    const handleInputChange = (field, value) => {
        if (['phone', 'alternatePhone', 'pincode', 'establishedYear'].includes(field)) {
            const numericValue = value.replace(/[^0-9]/g, '');
            if (['phone', 'alternatePhone'].includes(field) && numericValue.length > 10) return;
            if (field === 'pincode' && numericValue.length > 6) return;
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

    const handleLoginChange = (e) => {
        setLoginData({
            ...loginData,
            [e.target.name]: e.target.value,
        });
    };

    const handleLoginSubmit = async (e) => {
        e.preventDefault();
        dispatch(loginStart());
        try {
            const response = await authService.login(loginData);
            dispatch(loginSuccess(response));
            toast.success("Welcome back! Loading your dashboard...");
            navigate("/dashboard");
        } catch (err) {
            dispatch(loginFailure(err.response?.data?.message || "Login failed"));
            toast.error(err.response?.data?.message || "Invalid credentials. Please try again.");
        }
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
            if (Object.values(formData.documents).some(doc => doc !== null)) {
                const docFormData = new FormData();
                docFormData.append('firstName', formData.firstName);
                docFormData.append('lastName', formData.lastName);
                docFormData.append('tempAgentId', Date.now().toString());

                Object.entries(formData.documents).forEach(([key, file]) => {
                    if (file) docFormData.append(key, file);
                });

                const uploadResponse = await apiClient.post('/inquiry/upload-agent-documents', docFormData, {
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
            if (error.response?.status === 429) {
                toast.error(error.response.data?.message || 'Wait a few minutes before trying again.');
            } else {
                toast.error('Failed to submit application. Please try again.');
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
                if (response.data?.success) setCountries(response.data.data);
            } catch (error) {
                console.error("Failed to fetch countries:", error);
            } finally {
                setIsLoadingCountries(false);
            }
        };
        fetchCountries();
    }, []);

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

    const logoLight = settings?.logo_light;

    return (
        <div className="agent-register-theme min-h-screen flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden transition-all duration-700">
            {/* Dynamic Premium Background */}
            <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
                <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-100/40 rounded-full blur-[120px] animate-pulse" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-blue-100/40 rounded-full blur-[120px] animate-pulse" style={{ animationDelay: '1s' }} />
                <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-[80%] h-[80%] bg-white/20 rounded-full blur-[100px]" />
                <div className="absolute top-1/4 right-1/4 w-[30%] h-[30%] bg-blue-50/50 rounded-full blur-[80px]" />
            </div>

            <div className={`w-full relative z-10 transition-all duration-500 ${isLoginPage ? 'max-w-md' : 'max-w-3xl'}`}>
                {/* Brand Header */}
                <div className="flex flex-col items-center mb-6 animate-in fade-in slide-in-from-top-4 duration-700">
                    <div className="bg-white/80 backdrop-blur-md p-4 rounded-3xl shadow-xl border border-white/50 mb-2 hover:scale-105 transition-transform cursor-pointer" onClick={handleBack}>
                        {logoLight ? (
                            <img src={logoLight} alt="Logo" className="h-12 w-auto object-contain" />
                        ) : (
                            <div className="h-12 w-12 rounded-xl bg-emerald-600 flex items-center justify-center shadow-lg">
                                <span className="text-2xl font-black text-white">{settings.platform_name?.charAt(0)}</span>
                            </div>
                        )}
                    </div>
                    <h1 className="text-2xl font-black text-gray-900 tracking-tight text-center">
                        Partner <span className="text-emerald-600">Portal</span>
                    </h1>
                    <p className="text-gray-500 text-sm font-bold tracking-widest uppercase mt-1 opacity-70 text-center">
                        {settings?.platform_name || ''}
                    </p>
                </div>

                <div className="bg-white rounded-xl md:rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.12)] overflow-hidden border border-gray-200 transition-all duration-500">
                    <div className="p-6 sm:p-8 md:p-12">
                        {/* Tab Switcher */}
                        <div className="flex bg-gray-100 p-1 rounded-xl mb-8 md:mb-12 max-w-[280px] mx-auto border border-gray-200/60">
                            <button
                                onClick={() => setIsLoginPage(false)}
                                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs sm:text-sm font-black transition-all duration-300 ${!isLoginPage ? 'bg-white text-emerald-700 shadow-sm' : 'text-gray-400 hover:text-gray-600 hover:bg-white/20'}`}
                            >
                                <UserPlus size={18} /> <span>Sign Up</span>
                            </button>
                            <button
                                onClick={() => setIsLoginPage(true)}
                                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs sm:text-sm font-black transition-all duration-300 ${isLoginPage ? 'bg-white text-emerald-700 shadow-sm' : 'text-gray-400 hover:text-gray-600 hover:bg-white/20'}`}
                            >
                                <LogIn size={18} /> <span>Sign In</span>
                            </button>
                        </div>

                        {isLoginPage ? (
                            <div className="animate-in fade-in slide-in-from-bottom-2 duration-700">
                                <div className="text-center mb-8 md:mb-10">
                                    <h2 className="text-3xl md:text-4xl font-black text-gray-900 tracking-tight" style={{ color: '#111827' }}>Welcome Back</h2>
                                    <p className="text-gray-500 mt-2 text-sm sm:text-base font-medium opacity-70">
                                        Access your dashboard to manage students and applications.
                                    </p>
                                </div>

                                <form onSubmit={handleLoginSubmit} className="space-y-5">
                                    <FormGroup label="Email Address">
                                        <div className="relative group/input">
                                            <Mail className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 group-focus-within/input:text-emerald-500 transition-colors" size={18} />
                                            <input
                                                type="email"
                                                name="email"
                                                value={loginData.email}
                                                onChange={handleLoginChange}
                                                placeholder="Email Address *"
                                                required
                                                className={`${inputClasses(false)} pl-11 h-12 bg-gray-50/50`}
                                            />
                                        </div>
                                    </FormGroup>

                                    <FormGroup label="Password">
                                        <div className="relative group/input">
                                            <Lock className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 group-focus-within/input:text-emerald-500 transition-colors" size={18} />
                                            <input
                                                type="password"
                                                name="password"
                                                value={loginData.password}
                                                onChange={handleLoginChange}
                                                placeholder="Password *"
                                                required
                                                className={`${inputClasses(false)} pl-11 h-12 bg-gray-50/50`}
                                            />
                                        </div>
                                        <div className="flex justify-end mt-1.5">
                                            <Link to="/forgot-password?role=AGENT" className="text-xs font-black text-emerald-600 hover:underline tracking-tight uppercase">
                                                Forgot password?
                                            </Link>
                                        </div>
                                    </FormGroup>

                                    <button
                                        type="submit"
                                        disabled={loginLoading}
                                        className={`w-full h-12 rounded-xl font-black text-white shadow-xl shadow-emerald-100 transform transition-all active:scale-[0.98] flex items-center justify-center gap-3 group/btn overflow-hidden relative mt-2 ${loginLoading
                                            ? 'bg-emerald-300 cursor-not-allowed'
                                            : `bg-emerald-600 hover:bg-emerald-700 hover:-translate-y-0.5`
                                            }`}
                                    >
                                        <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 transform translate-x-[-100%] group-hover/btn:translate-x-[100%] transition-transform duration-1000" />
                                        {loginLoading ? (
                                            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                        ) : (
                                            <>
                                                <span>Sign In Now</span>
                                                <ChevronRight size={18} className="group-hover/btn:translate-x-1 transition-transform" />
                                            </>
                                        )}
                                    </button>
                                </form>
                            </div>
                        ) : (
                            <div className="animate-in fade-in slide-in-from-bottom-2 duration-700">
                                <div className="text-center mb-8 md:mb-10">
                                    <h2 className="text-3xl md:text-4xl font-black text-gray-900 tracking-tight" style={{ color: '#111827' }}>Become a Partner</h2>
                                    <p className="text-gray-500 mt-2 text-sm sm:text-base font-medium opacity-70">
                                        Become an Authorized Recruitment Partner for {settings?.platform_name || ''}
                                    </p>
                                </div>

                                <form onSubmit={handleSubmit} className="space-y-6">
                                    {/* Personal Info */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-5">
                                        <FormGroup label="First Name" error={errors.firstName}>
                                            <div className="relative group/input">
                                                <UserCircle className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 group-focus-within/input:text-emerald-500 transition-colors" size={18} />
                                                <input
                                                    type="text"
                                                    required
                                                    value={formData.firstName}
                                                    onChange={(e) => handleInputChange('firstName', e.target.value)}
                                                    className={`${inputClasses(errors.firstName)} pl-11 h-12 bg-gray-50/30`}
                                                    placeholder="First Name *"
                                                />
                                            </div>
                                        </FormGroup>
                                        <FormGroup label="Last Name" error={errors.lastName}>
                                            <div className="relative group/input">
                                                <UserCircle className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 group-focus-within/input:text-emerald-500 transition-colors" size={18} />
                                                <input
                                                    type="text"
                                                    required
                                                    value={formData.lastName}
                                                    onChange={(e) => handleInputChange('lastName', e.target.value)}
                                                    className={`${inputClasses(errors.lastName)} pl-11 h-12 bg-gray-50/30`}
                                                    placeholder="Last Name *"
                                                />
                                            </div>
                                        </FormGroup>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-5">
                                        <FormGroup label="Email ID" error={errors.email || errors.emailVerified}>
                                            <div className="flex flex-col sm:flex-row gap-2">
                                                <div className="relative flex-1 group/input">
                                                    <Mail className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 group-focus-within/input:text-emerald-500 transition-colors" size={18} />
                                                    <input
                                                        type="email"
                                                        required
                                                        disabled={isEmailVerified || otpSent}
                                                        value={formData.email}
                                                        onChange={(e) => handleInputChange('email', e.target.value)}
                                                        className={`${inputClasses(errors.email || errors.emailVerified)} pl-11 h-12 bg-gray-50/30 w-full`}
                                                        placeholder="Email Address *"
                                                    />
                                                </div>
                                                {!isEmailVerified && !otpSent && (
                                                    <button
                                                        type="button"
                                                        onClick={handleSendOtp}
                                                        disabled={isSendingOtp || !formData.email}
                                                        className="w-full sm:w-auto sm:px-6 bg-emerald-600 text-white rounded-xl font-black text-xs hover:bg-emerald-700 disabled:bg-gray-200 transition-all shadow-lg shadow-emerald-500/10 uppercase tracking-widest h-12"
                                                    >
                                                        {isSendingOtp ? '...' : 'Verify'}
                                                    </button>
                                                )}
                                                {isEmailVerified && (
                                                    <div className="flex items-center justify-center text-emerald-600 font-bold text-sm px-4 bg-emerald-50 rounded-xl h-12">
                                                        <CheckCircle2 size={20} className="mr-2" />
                                                        <span>Verified</span>
                                                    </div>
                                                )}
                                            </div>
                                        </FormGroup>

                                        <FormGroup label="Contact Number" error={errors.phone}>
                                            <div className="flex gap-2">
                                                <select
                                                    value={formData.countryCode}
                                                    onChange={(e) => handleInputChange('countryCode', e.target.value)}
                                                    className="w-20 px-2 bg-gray-50/30 border-2 border-gray-200 rounded-xl text-sm font-black outline-none cursor-pointer hover:border-emerald-300 focus:border-emerald-500 transition-all h-12"
                                                >
                                                    {countries.map((c, i) => (
                                                        <option key={`${c.code}-${i}`} value={`+${c.phone[0]}`}>
                                                            +{c.phone[0]}
                                                        </option>
                                                    ))}
                                                    {countries.length === 0 && <option value="+91">+91</option>}
                                                </select>
                                                <div className="relative flex-1 group/input">
                                                    <Phone className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 group-focus-within/input:text-emerald-500 transition-colors" size={18} />
                                                    <input
                                                        type="tel"
                                                        required
                                                        value={formData.phone}
                                                        onChange={(e) => handleInputChange('phone', e.target.value)}
                                                        className={`${inputClasses(errors.phone)} pl-11 h-12 bg-gray-50/30`}
                                                        placeholder="Contact Number *"
                                                    />
                                                </div>
                                            </div>
                                        </FormGroup>
                                    </div>

                                    {otpSent && !isEmailVerified && (
                                        <div className="p-6 bg-white rounded-xl border-2 border-dashed border-emerald-200 animate-in zoom-in-95 duration-500">
                                            <div className="text-center mb-6">
                                                <p className="text-sm font-black text-gray-900 tracking-tight">Enter Verification Code</p>
                                                <p className="text-xs text-gray-500 mt-1">We've sent a 6-digit code to {formData.email}</p>
                                            </div>
                                            <div className="flex flex-col sm:flex-row gap-3">
                                                <input
                                                    type="text"
                                                    maxLength="6"
                                                    value={otp}
                                                    onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ''))}
                                                    className="flex-1 px-4 h-12 bg-gray-50 border-2 border-gray-200 rounded-xl focus:border-emerald-500 outline-none font-black text-center tracking-[0.2em] sm:tracking-[0.4em] text-lg sm:text-xl text-emerald-600"
                                                    placeholder="000000"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={handleVerifyOtp}
                                                    disabled={isVerifyingOtp || otp.length < 6}
                                                    className="w-full sm:w-auto px-6 bg-emerald-600 text-white rounded-xl font-black text-xs hover:bg-emerald-700 disabled:bg-gray-100 disabled:text-gray-400 transition-all shadow-xl shadow-emerald-500/10 h-12"
                                                >
                                                    {isVerifyingOtp ? '...' : 'Verify'}
                                                </button>
                                            </div>
                                            <div className="mt-3 flex justify-center">
                                                <button
                                                    type="button"
                                                    onClick={() => { handleSendOtp(); setOtp(''); }}
                                                    disabled={isSendingOtp}
                                                    className="text-[11px] font-black text-emerald-600 hover:underline uppercase tracking-widest disabled:opacity-50"
                                                >
                                                    {isSendingOtp ? 'Sending...' : 'Resend OTP'}
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {/* Company Info */}
                                    <div className="space-y-6 pt-5 border-t border-gray-100">
                                        <FormGroup label="Company Name" error={errors.companyName}>
                                            <div className="relative group/input">
                                                <Building2 className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 group-focus-within/input:text-emerald-500 transition-colors" size={18} />
                                                <input
                                                    type="text"
                                                    required
                                                    value={formData.companyName}
                                                    onChange={(e) => handleInputChange('companyName', e.target.value)}
                                                    className={`${inputClasses(errors.companyName)} pl-11 h-12 bg-gray-50/50`}
                                                    placeholder="Company Name *"
                                                />
                                            </div>
                                        </FormGroup>

                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-5">
                                            <FormGroup label="City" error={errors.city}>
                                                <input
                                                    type="text"
                                                    required
                                                    value={formData.city}
                                                    onChange={(e) => handleInputChange('city', e.target.value)}
                                                    className={`${inputClasses(errors.city)} h-12 bg-gray-50/30`}
                                                    placeholder="City *"
                                                />
                                            </FormGroup>
                                            <FormGroup label="State" error={errors.state}>
                                                {formData.country === 'India' ? (
                                                    <select
                                                        required
                                                        value={formData.state}
                                                        onChange={(e) => handleInputChange('state', e.target.value)}
                                                        className={`${inputClasses(errors.state)} h-12 bg-gray-50/30 w-full`}
                                                    >
                                                        <option value="" disabled hidden>State *</option>
                                                        {states.map(s => <option key={s} value={s}>{s}</option>)}
                                                    </select>
                                                ) : (
                                                    <input
                                                        type="text"
                                                        required
                                                        value={formData.state}
                                                        onChange={(e) => handleInputChange('state', e.target.value)}
                                                        className={`${inputClasses(errors.state)} h-12 bg-gray-50/30 w-full`}
                                                        placeholder="State/Province *"
                                                    />
                                                )}
                                            </FormGroup>
                                            <FormGroup label="PIN Code" error={errors.pincode}>
                                                <input
                                                    type="text"
                                                    required
                                                    maxLength="6"
                                                    value={formData.pincode}
                                                    onChange={(e) => handleInputChange('pincode', e.target.value)}
                                                    className={`${inputClasses(errors.pincode)} h-12 bg-gray-50/30`}
                                                    placeholder="PIN Code *"
                                                />
                                            </FormGroup>
                                        </div>

                                        <FormGroup label="Country">
                                            <div className="relative group/input">
                                                <Globe className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 group-focus-within/input:text-emerald-500 transition-colors" size={18} />
                                                <select
                                                    required
                                                    value={formData.country}
                                                    onChange={(e) => handleInputChange('country', e.target.value)}
                                                    className={`${inputClasses()} pl-11 h-12 bg-gray-50/50`}
                                                >
                                                    <option value="India">India</option>
                                                    {countries.map((c, i) => (
                                                        <option key={`country-${i}`} value={c.name}>{c.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                        </FormGroup>
                                    </div>

                                    {/* Consent */}
                                    <div className="pt-3">
                                        <label className="flex items-start gap-4 cursor-pointer group px-4 py-2 rounded-xl hover:bg-emerald-50/50 transition-colors">
                                            <div className="relative flex items-center mt-1">
                                                <input
                                                    type="checkbox"
                                                    required
                                                    checked={formData.termsAccepted}
                                                    onChange={(e) => handleInputChange('termsAccepted', e.target.checked)}
                                                    className="w-5 h-5 rounded-md border-2 border-gray-300 text-emerald-600 focus:ring-emerald-500 transition-all cursor-pointer"
                                                />
                                            </div>
                                            <span className="text-sm font-bold text-gray-700 leading-relaxed select-none">
                                                I agree to the <Link to="/terms" className="text-emerald-800 font-black hover:underline px-1">Terms & Conditions</Link> and certify that all information is correct.
                                            </span>
                                        </label>
                                    </div>

                                    {/* Register Button */}
                                    <button
                                        type="submit"
                                        disabled={isSubmitting}
                                        className={`w-full h-14 mt-2 rounded-xl font-black text-white shadow-xl shadow-emerald-500/20 transform transition-all active:scale-[0.98] flex items-center justify-center gap-3 group/btn overflow-hidden relative ${isSubmitting
                                            ? 'bg-emerald-300 cursor-not-allowed'
                                            : `bg-emerald-600 hover:bg-emerald-700 hover:-translate-y-0.5`
                                            }`}
                                    >
                                        <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 transform translate-x-[-100%] group-hover/btn:translate-x-[100%] transition-transform duration-1000" />
                                        {isSubmitting ? (
                                            <div className="w-6 h-6 border-3 border-white/20 border-t-white rounded-full animate-spin"></div>
                                        ) : (
                                            <>
                                                <span className="text-base uppercase tracking-tight">Create Partner Account</span>
                                                <Send size={18} className="group-hover/btn:translate-x-1 transition-transform" />
                                            </>
                                        )}
                                    </button>
                                </form>
                            </div>
                        )}

                        <div className="mt-6 flex flex-col items-center gap-4">
                            <button
                                type="button"
                                onClick={handleBack}
                                className="cursor-pointer inline-flex items-center text-sm font-black text-gray-400 hover:text-emerald-600 transition-all group scale-100 hover:scale-105"
                            >
                                <ArrowLeft size={18} className="mr-2 group-hover:-translate-x-1 transition-transform" />
                                <span className="uppercase tracking-widest leading-none">Back to Website</span>
                            </button>

                            <div className="w-12 h-1 bg-gray-100 rounded-full" />

                            <p className="text-gray-400 text-xs font-black uppercase tracking-[0.2em] text-center">
                                &copy; {new Date().getFullYear()} {settings.platform_name || 'Britannica'}. All Rights Reserved.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

/* Helper Components */
const FormGroup = ({ label, error, children }) => (
    <div className="space-y-1 flex-1 animate-in fade-in slide-in-from-left-2 duration-500">
        <label className="sr-only">{label} *</label>
        {children}
        {error && (
            <p className="text-red-500 text-[10px] font-black uppercase tracking-wider mt-1 ml-1 animate-bounce">{error}</p>
        )}
    </div>
);

const inputClasses = (error) => `
    w-full px-4 py-2 text-sm bg-white border-2 ${error ? 'border-red-500' : 'border-gray-200 hover:border-emerald-300'}
    rounded-xl focus:ring-4 focus:ring-emerald-500/5 focus:border-emerald-500
    transition-all outline-none font-bold text-gray-700 placeholder:text-gray-400 placeholder:font-medium
`;

export default PartnerApplicationForm;
