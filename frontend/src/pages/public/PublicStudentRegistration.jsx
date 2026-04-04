import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { selectSettings } from '../../store/slices/settingsSlice';
import {
    loginStart,
    loginSuccess,
    loginFailure,
} from '../../store/slices/authSlice';
import authService from '../../services/authService';
import studentService from '../../services/studentService';
import {
    ArrowLeft, Save, ArrowRight, Check, User, GraduationCap, FileText, Info, UploadCloud,
    Mail, Lock, ChevronRight, LogIn, UserPlus, UserCircle, CheckCircle2, Globe, Send, Phone
} from 'lucide-react';
import { useToast } from '../../components/ui/toast';
import { getTempStudentId, saveTempStudentId, clearTempStudentId, getDaysUntilExpiry } from '../../utils/draftStorage';
import EmailVerification from '../../components/EmailVerification';
import DocumentUpload from '../../components/common/DocumentUpload';
import SearchableSelect from '../../components/ui/SearchableSelect';
import useCountries from '../../hooks/useCountries';
import { ROLES } from '../../utils/constants';
import {
    validateDate,
    validateEmail,
    validateMobile,
    validateNumber,
    validateRequired
} from '../../utils/validation';
const INDIAN_STATES = [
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

const PublicStudentRegistration = () => {
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const toast = useToast();
    const settings = useSelector(selectSettings);
    const { loading: loginLoading } = useSelector((state) => state.auth);
    const { countries: countriesData, phoneCodes: phoneCode, loading: countriesLoading } = useCountries();

    const [isLoginPage, setIsLoginPage] = useState(false);

    // SEO and OG Tags
    useEffect(() => {
        const publicOrigin = (window.location.origin || '').replace(/\/$/, '');
        const title = "Start Your Application | BIMI University (Kyrgyzstan) Student Registration";
        const description = "Begin your journey to a medical degree at BIMI University (Kyrgyzstan). Our easy registration process helps you apply for medical programs in Kyrgyzstan today.";
        const ogImage = publicOrigin + "/og-image/Student.jpeg";
        const currentUrl = publicOrigin + window.location.pathname + window.location.search;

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
            element.setAttribute('content', content);
        };

        // Standard SEO
        setMetaTag('description', description, 'name');

        let canonical = document.querySelector('link[rel="canonical"]');
        if (!canonical) {
            canonical = document.createElement('link');
            canonical.setAttribute('rel', 'canonical');
            document.head.appendChild(canonical);
        }
        canonical.setAttribute('href', currentUrl);

        // Open Graph tags
        setMetaTag('og:title', title);
        setMetaTag('og:description', description);
        setMetaTag('og:image', ogImage);
        setMetaTag('og:url', currentUrl);
        setMetaTag('og:type', 'website');
        setMetaTag('og:image:width', '1200');
        setMetaTag('og:image:height', '630');

        // Twitter tags
        setMetaTag('twitter:card', 'summary_large_image', 'name');
        setMetaTag('twitter:url', currentUrl, 'name');
        setMetaTag('twitter:title', title, 'name');
        setMetaTag('twitter:description', description, 'name');
        setMetaTag('twitter:image', ogImage, 'name');

        return () => {
            document.title = settings?.platform_name;
        };
    }, [settings?.platform_name]);
    const [loginData, setLoginData] = useState({ email: '', password: '', role: ROLES.STUDENT });

    const [currentStep, setCurrentStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [resumingDraft, setResumingDraft] = useState(false);
    const [selectedFiles, setSelectedFiles] = useState({});
    const [uploadingFiles, setUploadingFiles] = useState(false);
    const [referralInfo, setReferralInfo] = useState(null);
    const [emailVerified, setEmailVerified] = useState(false);
    const [errors, setErrors] = useState({});
    const [showLeadForm, setShowLeadForm] = useState(false);
    const [leadSuccess, setLeadSuccess] = useState(false);

    const generalRef = useRef(null);
    const educationRef = useRef(null);
    const testScoresRef = useRef(null);
    const backgroundRef = useRef(null);
    const documentsRef = useRef(null);

    const [formData, setFormData] = useState({
        // Step 1: Personal Information
        firstName: '',
        lastName: '',
        email: '',
        mobile: '',
        c_code: '91',
        father: '',
        mother: '',
        dob: '',
        first_language: '',
        nationality: '',
        passport_number: '',
        passport_expiry: '',
        marital_status: 'Single',
        gender: 'Male',
        home_address: '',
        city: '',
        state: '',
        country: 'India',
        zipcode: '',
        home_contact_number: '',
        referredBy: '',
        // Step 2: Education
        education_country: '',
        highest_level: '',
        grading_scheme: '',
        grade_average: '',
        // Step 3: Test Scores
        exam_type: '',
        exam_date: '',
        listening_score: '',
        reading_score: '',
        writing_score: '',
        speaking_score: '',
        overall_score: '',
        // Step 4: Background
        documents: [], // Array to store { documentType, documentUrl, documentName }
        identity_type: 'Aadhaar', // Default value
        identity_number: '',       // Initialize to empty string
        visa_refusal: '',
        study_permit: '',
        background_details: ''
    });

    // On component mount: Check for draft or referral
    useEffect(() => {
        const initializeForm = async () => {
            const tempId = getTempStudentId();
            const urlParams = new URLSearchParams(window.location.search);
            const referralCode = urlParams.get('ref');

            if (tempId) {
                // Resume existing draft
                await resumeDraft(tempId);
            } else if (referralCode) {
                // New registration with referral - Show Lead Form first
                setFormData(prev => ({ ...prev, referredBy: referralCode }));
                setShowLeadForm(true);
                await fetchReferralInfo(referralCode);
            }
        };

        initializeForm();
    }, []);

    // Fetch referral info to show who referred them
    const fetchReferralInfo = async (refCode) => {
        try {
            const response = await studentService.validateReferral(refCode);
            if (response.success) {
                setReferralInfo(response.referrer);
            }
        } catch (error) {
            console.error('Invalid referral:', error);
            // Don't toast error here, just let it fail silently if it's just a ref link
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

    const handleBack = () => {
        window.location.href = 'https://bimi.edu.kg/';
    };

    // Resume draft function
    const resumeDraft = async (tempId) => {
        try {
            setResumingDraft(true);
            const response = await studentService.getDraft(tempId);
            const { student } = response;

            // Auto-fill form data, ensuring no fields are undefined
            setFormData(prev => ({
                ...prev,
                ...student.formData,
                identity_type: student.formData.identity_type || 'Passport',
                identity_number: student.formData.identity_number || '',
                // Ensure other potential undefineds are handled if needed
            }));
            setCurrentStep(student.currentStep);
            setEmailVerified(student.isEmailVerified || false);

            if (student.referredBy) {
                await fetchReferralInfo(student.referredBy);
            }

            const daysLeft = getDaysUntilExpiry();
            toast.success(`Welcome back! Your progress has been saved. ${daysLeft} days remaining.`);
        } catch (error) {
            console.error('Failed to resume draft:', error);
            clearTempStudentId();
            toast.error('Failed to resume your application. Starting fresh.');
        } finally {
            setResumingDraft(false);
        }
    };

    const validateField = (name, value) => {
        let error = '';
        switch (name) {
            case 'firstName':
                error = validateRequired(value, 'First name');
                break;
            case 'lastName':
                error = validateRequired(value, 'Last name');
                break;
            case 'email':
                error = validateEmail(value);
                break;
            case 'mobile':
                error = validateMobile(value);
                break;
            case 'dob':
                error = validateDate(value, { past: true, label: 'Date of Birth' });
                if (!error && value) {
                    const year = new Date(value).getFullYear();
                    if (year < 1900) error = 'Please enter a valid birth year';
                }
                break;
            case 'passport_expiry':
                if (value) {
                    error = validateDate(value, { label: 'Passport' });
                    if (!error) {
                        const date = new Date(value);
                        const today = new Date();
                        today.setHours(0, 0, 0, 0);

                        const sixMonthsFuture = new Date();
                        sixMonthsFuture.setMonth(today.getMonth() + 6);
                        sixMonthsFuture.setHours(0, 0, 0, 0);

                        if (date < sixMonthsFuture) error = 'Passport must be valid for at least 6 months';
                        if (date.getFullYear() > 2100) error = 'Please enter a realistic expiry year';
                    }
                }
                break;
            case 'exam_date':
                if (value) {
                    error = validateDate(value, { past: true, label: 'Exam date' });
                    if (!error) {
                        const year = new Date(value).getFullYear();
                        if (year < 1990) error = 'Please enter a valid exam year (1990-Present)';
                    }
                }
                break;
            case 'listening_score':
            case 'reading_score':
            case 'writing_score':
            case 'speaking_score':
            case 'overall_score':
                error = validateNumber(value, { positive: true, label: 'Score' });
                break;
            case 'zipcode':
                error = validateNumber(value, { label: 'Pincode' });
                if (!error && value && value.length < 5) error = 'Pincode must be at least 5 digits';
                break;
            default:
                break;
        }
        return error;
    };



    const handleChange = (e) => {
        let { name, value } = e.target;

        // Score Fields Validation (Listening, Reading, Writing, Speaking, Overall)
        if (['listening_score', 'reading_score', 'writing_score', 'speaking_score', 'overall_score'].includes(name)) {
            // Allow only numeric and one decimal point
            let cleanVal = value.replace(/[^0-9.]/g, '');
            const parts = cleanVal.split('.');
            if (parts.length > 2) cleanVal = parts[0] + '.' + parts.slice(1).join('');

            // Limit to one decimal place
            if (parts.length === 2 && parts[1].length > 1) {
                cleanVal = parts[0] + '.' + parts[1].slice(0, 1);
            }

            // Limit to max 9.9
            if (cleanVal !== "" && !isNaN(cleanVal)) {
                const num = parseFloat(cleanVal);
                if (num > 9.9) return;
            }
            value = cleanVal;
        }

        // Input Filtering: Only allow numbers for mobile and zipcode
        if (name === 'mobile' || name === 'zipcode' || name === 'home_contact_number') {
            value = value.replace(/\D/g, ''); // Remove non-digits
        }

        if (name === 'country') {
            setFormData(prev => ({ ...prev, [name]: value, state: '' }));
        } else {
            setFormData(prev => ({ ...prev, [name]: value }));
        }

        // Live Validation
        const error = validateField(name, value);
        setErrors(prev => ({
            ...prev,
            [name]: error
        }));
    };

    // Validate current step before saving/proceeding
    const validateCurrentStep = () => {
        const newErrors = {};
        let isValid = true;
        const today = new Date();

        // Helper to set error
        const setError = (field, message) => {
            newErrors[field] = message;
            isValid = false;
        };

        if (currentStep === 1) {
            if (!formData.firstName?.trim()) setError('firstName', 'First Name is required');
            if (!formData.lastName?.trim()) setError('lastName', 'Last Name is required');
            if (!formData.email?.trim()) setError('email', 'Email Address is required');
            if (!formData.mobile?.trim()) setError('mobile', 'Mobile Number is required');
            if (!formData.nationality) setError('nationality', 'Nationality is required');

            // DOB Validation
            if (!formData.dob) {
                setError('dob', 'Date of Birth is required');
            } else {
                const dobDate = new Date(formData.dob);
                const minYear = 1900;
                const maxYear = today.getFullYear();

                if (dobDate > today) setError('dob', 'Date of Birth cannot be in the future');
                else if (dobDate.getFullYear() < minYear) setError('dob', 'Invalid Date of Birth');
                else if (dobDate.getFullYear().toString().length > 4) setError('dob', 'Invalid Year');
            }

            // Passport Expiry Validation (Must be > 6 months from today if provided)
            if (formData.passport_expiry) {
                const expiryDate = new Date(formData.passport_expiry);
                const sixMonthsFuture = new Date();
                sixMonthsFuture.setMonth(sixMonthsFuture.getMonth() + 6);
                const maxExpiryYear = today.getFullYear() + 20; // Reasonable cap (20 years)

                if (expiryDate < today) setError('passport_expiry', 'Passport has expired');
                else if (expiryDate < sixMonthsFuture) setError('passport_expiry', 'Passport must be valid for at least 6 months');
                else if (expiryDate.getFullYear() > maxExpiryYear) setError('passport_expiry', 'Invalid Expiry Date (Year too far in future)');
                else if (expiryDate.getFullYear().toString().length > 4) setError('passport_expiry', 'Invalid Year');
            }

            if (!emailVerified) {
                toast.error('Please verify your email address before proceeding');
                isValid = false;
            }
        }

        if (currentStep === 2) {
            if (!formData.education_country) setError('education_country', 'Country is required');
            if (!formData.highest_level) setError('highest_level', 'Highest Level is required');
            if (!formData.grading_scheme) setError('grading_scheme', 'Grading Scheme is required');
            if (!formData.grade_average?.trim()) setError('grade_average', 'Grade Average is required');
        }

        if (currentStep === 3) {
            if (!formData.exam_type) setError('exam_type', 'Exam Type is required');
            if (!formData.exam_date) {
                setError('exam_date', 'Exam Date is required');
            } else {
                const examDate = new Date(formData.exam_date);
                if (examDate.getFullYear().toString().length > 4) setError('exam_date', 'Invalid Year');
                // Exam date can be slightly in future if booked? Usually score report implies past.
                // But let's just cap the year to reasonable size.
            }

            // Score Validation Helper
            const validateScore = (field, label) => {
                const val = formData[field];
                if (!val) {
                    setError(field, `${label} is required`);
                } else if (isNaN(val) || Number(val) < 0) {
                    setError(field, 'Must be a positive number');
                } else if (!/^\d+(\.\d{1,1})?$/.test(val)) {
                    // Allow 1 decimal place max, or integer
                    // Actually, usually checks against alphabets are covered by isNaN, but let's be strict
                    setError(field, 'Invalid format (e.g. 7.5)');
                }
            };

            validateScore('listening_score', 'Listening Score');
            validateScore('reading_score', 'Reading Score');
            validateScore('writing_score', 'Writing Score');
            validateScore('speaking_score', 'Speaking Score');
            validateScore('overall_score', 'Overall Score');
        }

        if (currentStep === 4) {
            if (!formData.visa_refusal) setError('visa_refusal', 'Please select an option');
            if (!formData.study_permit) setError('study_permit', 'Please select an option');
        }

        if (currentStep === 5) {
            // Document existence check (chk uploaded OR selected)
            const getDoc = (type) => {
                const uploaded = formData.documents?.find(d => d.documentType === type);
                const selected = selectedFiles[type];
                return uploaded || selected;
            };
            const docErrors = [];

            if (!getDoc('photo')) docErrors.push('Student Photo');
            if (!getDoc('identity_proof')) docErrors.push('Identity Proof');
            if (!getDoc('marksheet_10')) docErrors.push('10th Marksheet');
            if (!getDoc('marksheet_12')) docErrors.push('12th Marksheet');
            if (!getDoc('resume')) docErrors.push('Resume');

            if (docErrors.length > 0) {
                toast.error(`Please upload: ${docErrors.join(', ')}`);
                isValid = false;
            }
        }

        setErrors(newErrors);

        // Show generic toast if validation failed
        if (!isValid && Object.keys(newErrors).length > 0) {
            toast.error('Please fix the errors in the form');
        }

        return isValid;
    };

    // Save current step
    const handleSaveStep = async () => {
        // Validate before saving
        if (!validateCurrentStep()) {
            return;
        }

        try {
            setLoading(true);
            const tempId = getTempStudentId();

            if (currentStep === 1 && !tempId) {
                // First time saving Step 1 - create draft
                const response = await studentService.saveDraftStep1({
                    firstName: formData.firstName,
                    lastName: formData.lastName,
                    email: formData.email,
                    mobile: formData.mobile,
                    c_code: formData.c_code,
                    referredBy: formData.referredBy,
                    father: formData.father,
                    mother: formData.mother,
                    dob: formData.dob,
                    first_language: formData.first_language,
                    nationality: formData.nationality,
                    passport_number: formData.passport_number,
                    passport_expiry: formData.passport_expiry,
                    marital_status: formData.marital_status,
                    gender: formData.gender,
                    home_address: formData.home_address,
                    city: formData.city,
                    state: formData.state,
                    country: formData.country,
                    zipcode: formData.zipcode,
                });

                saveTempStudentId(response.tempStudentId);
                toast.success('Step 1 saved! You can resume anytime.');
            } else if (tempId) {
                // Update existing draft
                await studentService.updateDraftStep(tempId, currentStep, {
                    stepData: formData
                });

                toast.success(`Step ${currentStep} saved successfully!`);
            }
        } catch (error) {
            console.error('Failed to save step:', error);
            toast.error('Failed to save progress. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleNext = async () => {
        // Validate before proceeding  
        if (!validateCurrentStep()) {
            return;
        }

        await handleSaveStep();
        if (currentStep < 5) {
            setCurrentStep(currentStep + 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    const handlePrevious = () => {
        if (currentStep > 1) {
            setCurrentStep(currentStep - 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    const handleFinalSubmit = async () => {
        try {
            setLoading(true);
            const tempId = getTempStudentId();

            if (!tempId) {
                toast.error('Session expired. Please start again.');
                return;
            }

            // Final step validation
            if (!validateCurrentStep()) {
                return;
            }

            // Upload any pending files first
            if (Object.keys(selectedFiles).length > 0) {
                const uploadSuccess = await uploadAllDocuments(tempId);
                if (!uploadSuccess) return;
            }

            // Set a default password or ask user for password
            const sanitizedData = {
                ...formData,
                dateOfBirth: formData.dob || null,
                passportExpiry: formData.passport_expiry || null,
                examDate: formData.exam_date || null,
                gender: formData.gender || null,
                maritalStatus: formData.marital_status || 'Single',

                // Add sanity checks for other optional fields
                fatherName: formData.father || null,
                motherName: formData.mother || null,
                homeContactNumber: formData.home_contact_number || null,
                referredBy: formData.referredBy || null,

                listeningScore: formData.listening_score || null,
                readingScore: formData.reading_score || null,
                writingScore: formData.writing_score || null,
                speakingScore: formData.speaking_score || null,
                overallScore: formData.overall_score || null,

                visaRefusal: formData.visa_refusal || null,
                studyPermit: formData.study_permit || null,
                backgroundDetails: formData.background_details || null,
            };

            console.log('Final Submission Data:', sanitizedData);

            const response = await studentService.completeRegistration(tempId, {
                finalStepData: sanitizedData,
                password: 'Student@123' // TODO: Let user set password
            });

            clearTempStudentId();
            toast.success('Registration completed successfully!');

            // Redirect to success page
            setTimeout(() => {
                navigate('/registration-success', {
                    state: {
                        setupToken: response.setupToken,
                        uniqueId: response.uniqueId,
                        email: formData.email
                    }
                });
            }, 2000);
        } catch (error) {
            console.error('Registration failed:', error);
            if (error.response?.data?.code === 'EMAIL_EXISTS') {
                toast.error('Email already registered. Please use a different email.');
            } else {
                toast.error('Registration failed. Please try again.');
            }
        } finally {
            setLoading(false);
        }
    };

    const steps = [
        { number: 1, title: 'Personal Info', icon: User },
        { number: 2, title: 'Education', icon: GraduationCap },
        { number: 3, title: 'Test Scores', icon: FileText },
        { number: 4, title: 'Background', icon: Info },
        { number: 5, title: 'Documents', icon: UploadCloud },
    ];

    // Helper to update document state after upload
    const handleDocumentUpload = (type, documentData) => {
        setFormData(prev => {
            // Remove existing doc of same type if it's a single-file type
            const newDocs = prev.documents ? prev.documents.filter(d => d.documentType !== type) : [];
            return {
                ...prev,
                documents: [...newDocs, documentData]
            };
        });

        // Remove from selectedFiles since it's now uploaded
        setSelectedFiles(prev => {
            const newSelected = { ...prev };
            delete newSelected[type];
            return newSelected;
        });
    };

    const handleFileSelection = (type, file) => {
        setSelectedFiles(prev => ({
            ...prev,
            [type]: file
        }));

        // Also clear error if any
        if (errors[type]) {
            setErrors(prev => ({ ...prev, [type]: '' }));
        }
    };

    // Upload all selected documents
    const uploadAllDocuments = async (tempId) => {
        try {
            setUploadingFiles(true);
            // Upload sequentially to avoid race conditions on the backend (VersionError)
            const results = [];
            for (const [docType, file] of Object.entries(selectedFiles)) {
                const formData = new FormData();
                formData.append('documentType', docType);
                formData.append('file', file);

                try {
                    const result = await studentService.uploadDraftDocument(tempId, formData);
                    results.push(result);
                } catch (err) {
                    console.error(`Failed to upload ${docType}:`, err);
                    results.push({ success: false, error: err });
                }
            }

            // Check if all uploads were successful and update formData
            const allSuccess = results.every(result => result && result.success);

            if (allSuccess) {
                setFormData(prev => {
                    let updatedDocs = [...(prev.documents || [])];
                    results.forEach(result => {
                        if (result && result.document) {
                            updatedDocs = updatedDocs.filter(d => d.documentType !== result.document.documentType);
                            updatedDocs.push(result.document);
                        }
                    });
                    return { ...prev, documents: updatedDocs };
                });

                setSelectedFiles({}); // Clear selection
                toast.success('Documents uploaded successfully!');
                return true;
            }
            return false;
        } catch (error) {
            console.error('Batch upload error:', error);
            toast.error('Failed to upload documents. Please try again.');
            return false;
        } finally {
            setUploadingFiles(false);
        }
    };

    const getDocumentUrl = (type) => {
        const doc = formData.documents?.find(d => d.documentType === type);
        return doc ? doc.documentUrl : null;
    };

    if (resumingDraft) {
        return (
            <div className="agent-register-theme min-h-screen flex items-center justify-center relative overflow-hidden">
                <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
                    <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-100/40 rounded-full blur-[120px] animate-pulse" />
                    <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-blue-100/40 rounded-full blur-[120px] animate-pulse" style={{ animationDelay: '1s' }} />
                </div>
                <div className="text-center relative z-10">
                    <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-indigo-600 mx-auto mb-4"></div>
                    <p className="text-gray-900 font-bold">Loading your saved application...</p>
                </div>
            </div>
        );
    }
    const handleLeadSubmit = async (e) => {
        e.preventDefault();

        // Validate lead fields using validateField utility
        const leadFields = ['firstName', 'lastName', 'email', 'mobile', 'country', 'state', 'city', 'zipcode'];
        const leadErrors = {};

        leadFields.forEach(field => {
            const error = validateField(field, formData[field]);
            if (error) {
                leadErrors[field] = error;
            } else if (!formData[field] || (typeof formData[field] === 'string' && !formData[field].trim())) {
                leadErrors[field] = 'Required';
            }
        });

        if (Object.keys(leadErrors).length > 0) {
            setErrors(leadErrors);
            toast.error('Please fix the errors in the form');
            return;
        }

        if (!emailVerified) {
            toast.error('Please verify your email address');
            return;
        }

        try {
            setLoading(true);
            const response = await studentService.saveDraftStep1({
                ...formData,
                shouldComplete: true
            });

            saveTempStudentId(response.tempStudentId);
            setLeadSuccess(true);

            // Redirect to success page
            setTimeout(() => {
                setLeadSuccess(false);
                navigate('/registration-success', {
                    state: {
                        setupToken: response.setupToken,
                        uniqueId: response.uniqueId,
                        email: formData.email,
                        fromLead: true
                    }
                });
            }, 2000);
        } catch (error) {
            console.error('Lead capture failed:', error);
            toast.error(error.response?.data?.message || 'Failed to capture details. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    if (showLeadForm || isLoginPage) {
        const logoLight = settings?.logo_light;

        return (
            <div className="agent-register-theme min-h-screen flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden transition-all duration-700">
                {/* Dynamic Premium Background */}
                <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
                    <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-100/40 rounded-full blur-[120px] animate-pulse" />
                    <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-blue-100/40 rounded-full blur-[120px] animate-pulse" style={{ animationDelay: '1s' }} />
                    <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-[80%] h-[80%] bg-white/20 rounded-full blur-[100px]" />
                </div>

                <div className={`w-full relative z-10 transition-all duration-500 ${isLoginPage ? 'max-w-md' : 'max-w-3xl'}`}>
                    {/* Brand Header */}
                    <div className="flex flex-col items-center mb-6 animate-in fade-in slide-in-from-top-4 duration-700">
                        <div className="bg-white/80 backdrop-blur-md p-4 rounded-3xl shadow-xl border border-white/50 mb-2 hover:scale-105 transition-transform cursor-pointer" onClick={handleBack}>
                            {logoLight ? (
                                <img src={logoLight} alt="Logo" className="h-12 w-auto object-contain" />
                            ) : (
                                <div className="h-12 w-12 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg">
                                    <span className="text-2xl font-black text-white">{settings.platform_name?.charAt(0)}</span>
                                </div>
                            )}
                        </div>
                        <h1 className="text-2xl font-black text-gray-900 tracking-tight text-center">
                            Student <span className="text-indigo-600">Portal</span>
                        </h1>
                        <p className="text-gray-500 text-sm font-bold tracking-widest uppercase mt-1 opacity-70 text-center">
                            Bishkek International Medical Institute (BIMI)
                        </p>
                    </div>

                    <div className="bg-white rounded-xl md:rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.12)] overflow-hidden border border-gray-200 transition-all duration-500">
                        <div className="p-6 sm:p-8 md:p-12">
                            {/* Tab Switcher */}
                            <div className="flex bg-gray-100 p-1 rounded-xl mb-8 md:mb-12 max-w-[280px] mx-auto border border-gray-200/60">
                                <button
                                    onClick={() => { setIsLoginPage(false); setShowLeadForm(true); }}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs sm:text-sm font-black transition-all duration-300 ${!isLoginPage ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-400 hover:text-gray-600 hover:bg-white/20'}`}
                                >
                                    <UserPlus size={18} /> <span>Sign Up</span>
                                </button>
                                <button
                                    onClick={() => { setIsLoginPage(true); setShowLeadForm(false); }}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs sm:text-sm font-black transition-all duration-300 ${isLoginPage ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-400 hover:text-gray-600 hover:bg-white/20'}`}
                                >
                                    <LogIn size={18} /> <span>Sign In</span>
                                </button>
                            </div>

                            {isLoginPage ? (
                                <div className="animate-in fade-in slide-in-from-bottom-2 duration-700">
                                    <div className="text-center mb-8 md:mb-10">
                                        <h2 className="text-3xl md:text-4xl font-black text-gray-900 tracking-tight">Welcome Back</h2>
                                        <p className="text-gray-500 mt-2 text-sm sm:text-base font-medium opacity-70">
                                            Access your student dashboard to track your application.
                                        </p>
                                    </div>

                                    <form onSubmit={handleLoginSubmit} className="space-y-5">
                                        <FormGroup label="Email Address">
                                            <div className="relative group/input">
                                                <Mail className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 group-focus-within/input:text-indigo-500 transition-colors" size={18} />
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
                                                <Lock className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 group-focus-within/input:text-indigo-500 transition-colors" size={18} />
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
                                                <Link to="/forgot-password?role=STUDENT" className="text-xs font-black text-indigo-600 hover:underline tracking-tight uppercase">
                                                    Forgot password?
                                                </Link>
                                            </div>
                                        </FormGroup>

                                        <button
                                            type="submit"
                                            disabled={loginLoading}
                                            className={`w-full h-12 rounded-xl font-black text-white shadow-xl shadow-indigo-100 transform transition-all active:scale-[0.98] flex items-center justify-center gap-3 group/btn overflow-hidden relative mt-2 ${loginLoading
                                                ? 'bg-indigo-300 cursor-not-allowed'
                                                : `bg-indigo-600 hover:bg-indigo-700 hover:-translate-y-0.5`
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
                                        <h2 className="text-3xl md:text-4xl font-black text-gray-900 tracking-tight">Student Registration</h2>
                                        <p className="text-gray-500 mt-2 text-sm sm:text-base font-medium opacity-70">
                                            Start your application process to BIMI University today.
                                        </p>
                                    </div>

                                    {leadSuccess ? (
                                        <div className="text-center py-10">
                                            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                                                <Check className="text-green-600 w-10 h-10" />
                                            </div>
                                            <h2 className="text-2xl font-bold text-gray-900 mb-4">Registration Successful!</h2>
                                            <p className="text-gray-600 text-lg">Loading the full application form...</p>
                                            <div className="mt-8 flex justify-center">
                                                <div className="animate-spin h-8 w-8 border-4 border-indigo-600 border-t-transparent rounded-full"></div>
                                            </div>
                                        </div>
                                    ) : (
                                        <form onSubmit={handleLeadSubmit} className="space-y-6">
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-5">
                                                <FormGroup label="First Name" error={errors.firstName}>
                                                    <div className="relative group/input">
                                                        <UserCircle className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 group-focus-within/input:text-indigo-500 transition-colors" size={18} />
                                                        <input
                                                            type="text"
                                                            required
                                                            name="firstName"
                                                            value={formData.firstName}
                                                            onChange={handleChange}
                                                            className={`${inputClasses(errors.firstName)} pl-11 h-12 bg-gray-50/30`}
                                                            placeholder="First Name *"
                                                        />
                                                    </div>
                                                </FormGroup>
                                                <FormGroup label="Last Name" error={errors.lastName}>
                                                    <div className="relative group/input">
                                                        <UserCircle className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 group-focus-within/input:text-indigo-500 transition-colors" size={18} />
                                                        <input
                                                            type="text"
                                                            required
                                                            name="lastName"
                                                            value={formData.lastName}
                                                            onChange={handleChange}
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
                                                            <Mail className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 group-focus-within/input:text-indigo-500 transition-colors" size={18} />
                                                            <input
                                                                type="email"
                                                                required
                                                                name="email"
                                                                disabled={emailVerified}
                                                                value={formData.email}
                                                                onChange={handleChange}
                                                                className={`${inputClasses(errors.email || errors.emailVerified)} pl-11 h-12 bg-gray-50/30 w-full`}
                                                                placeholder="Email Address *"
                                                            />
                                                        </div>
                                                        {emailVerified && (
                                                            <div className="flex items-center justify-center text-green-600 font-bold text-sm px-4 bg-green-50 rounded-xl h-12">
                                                                <CheckCircle2 size={20} className="mr-2" />
                                                                <span>Verified</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </FormGroup>

                                                <FormGroup label="Mobile Number" error={errors.mobile}>
                                                    <div className="flex gap-2">
                                                        <select
                                                            value={formData.c_code}
                                                            onChange={(e) => handleChange({ target: { name: 'c_code', value: e.target.value } })}
                                                            className="w-20 px-2 bg-gray-50/30 border-2 border-gray-200 rounded-xl text-sm font-black outline-none cursor-pointer hover:border-indigo-300 focus:border-indigo-500 transition-all h-12"
                                                        >
                                                            {phoneCode.map((c, i) => (
                                                                <option key={`${c.phonecode}-${i}`} value={c.phonecode}>
                                                                    +{c.phonecode}
                                                                </option>
                                                            ))}
                                                            {phoneCode.length === 0 && <option value="91">+91</option>}
                                                        </select>
                                                        <div className="relative flex-1 group/input">
                                                            <Phone className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 group-focus-within/input:text-indigo-500 transition-colors" size={18} />
                                                            <input
                                                                type="tel"
                                                                required
                                                                name="mobile"
                                                                value={formData.mobile}
                                                                onChange={handleChange}
                                                                className={`${inputClasses(errors.mobile)} pl-11 h-12 bg-gray-50/30`}
                                                                placeholder="Mobile Number *"
                                                            />
                                                        </div>
                                                    </div>
                                                </FormGroup>
                                            </div>

                                            {!emailVerified && formData.email && (
                                                <div className="animate-in zoom-in-95 duration-500">
                                                    <EmailVerification
                                                        email={formData.email}
                                                        onVerified={() => setEmailVerified(true)}
                                                    />
                                                </div>
                                            )}

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5 border-t border-gray-100 pt-6">
                                                <FormGroup label="Country" error={errors.country}>
                                                    <div className="relative group/input">
                                                        <Globe className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 group-focus-within/input:text-indigo-500 transition-colors" size={18} />
                                                        <select
                                                            required
                                                            name="country"
                                                            value={formData.country}
                                                            onChange={(e) => {
                                                                handleChange(e);
                                                                if (!formData.nationality) {
                                                                    handleChange({ target: { name: 'nationality', value: e.target.value } });
                                                                }
                                                            }}
                                                            className={`${inputClasses(errors.country)} pl-11 h-12 bg-gray-50/50`}
                                                        >
                                                            <option value="" disabled hidden>Select Country *</option>
                                                            {countriesData.map((c, i) => (
                                                                <option key={`country-${i}`} value={c.name}>{c.name}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                </FormGroup>
                                                <FormGroup label="State" error={errors.state}>
                                                    {formData.country === 'India' ? (
                                                        <select
                                                            required
                                                            name="state"
                                                            value={formData.state}
                                                            onChange={handleChange}
                                                            className={`${inputClasses(errors.state)} h-12 bg-gray-50/30 w-full`}
                                                        >
                                                            <option value="" disabled hidden>Select State *</option>
                                                            {INDIAN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                                                        </select>
                                                    ) : (
                                                        <input
                                                            type="text"
                                                            required
                                                            name="state"
                                                            value={formData.state}
                                                            onChange={handleChange}
                                                            className={`${inputClasses(errors.state)} h-12 bg-gray-50/30`}
                                                            placeholder="State/Province *"
                                                        />
                                                    )}
                                                </FormGroup>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
                                                <FormGroup label="City" error={errors.city}>
                                                    <input
                                                        type="text"
                                                        required
                                                        name="city"
                                                        value={formData.city}
                                                        onChange={handleChange}
                                                        className={`${inputClasses(errors.city)} h-12 bg-gray-50/30`}
                                                        placeholder="City *"
                                                    />
                                                </FormGroup>
                                                <FormGroup label="Pincode" error={errors.zipcode}>
                                                    <input
                                                        type="text"
                                                        required
                                                        name="zipcode"
                                                        value={formData.zipcode}
                                                        onChange={handleChange}
                                                        className={`${inputClasses(errors.zipcode)} h-12 bg-gray-50/30`}
                                                        placeholder="Pincode *"
                                                    />
                                                </FormGroup>
                                            </div>

                                            <button
                                                type="submit"
                                                disabled={loading || !emailVerified}
                                                className={`w-full h-14 mt-2 rounded-xl font-black text-white shadow-xl shadow-indigo-500/20 transform transition-all active:scale-[0.98] flex items-center justify-center gap-3 group/btn overflow-hidden relative ${loading || !emailVerified
                                                    ? 'bg-indigo-300 cursor-not-allowed'
                                                    : `bg-indigo-600 hover:bg-indigo-700 hover:-translate-y-0.5`
                                                    }`}
                                            >
                                                <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 transform translate-x-[-100%] group-hover/btn:translate-x-[100%] transition-transform duration-1000" />
                                                {loading ? (
                                                    <div className="w-6 h-6 border-3 border-white/20 border-t-white rounded-full animate-spin"></div>
                                                ) : (
                                                    <>
                                                        <span className="text-base uppercase tracking-tight">Continue to Application</span>
                                                        <Send size={18} className="group-hover/btn:translate-x-1 transition-transform" />
                                                    </>
                                                )}
                                            </button>

                                            <div className="text-center">
                                                <button
                                                    type="button"
                                                    onClick={() => setShowLeadForm(false)}
                                                    className="text-indigo-600 font-bold hover:underline text-xs uppercase tracking-widest"
                                                >
                                                    Skip to full form
                                                </button>
                                            </div>
                                        </form>
                                    )}
                                </div>
                            )}

                            <div className="mt-8 pt-8 border-t border-gray-100 flex flex-col items-center gap-4">
                                <button
                                    type="button"
                                    onClick={handleBack}
                                    className="cursor-pointer inline-flex items-center text-sm font-black text-gray-400 hover:text-indigo-600 transition-all group scale-100 hover:scale-105"
                                >
                                    <ArrowLeft size={18} className="mr-2 group-hover:-translate-x-1 transition-transform" />
                                    <span className="uppercase tracking-widest leading-none">Back to Website</span>
                                </button>

                                <p className="text-gray-400 text-xs font-black uppercase tracking-[0.2em] text-center">
                                    &copy; {new Date().getFullYear()} {settings.platform_name || 'Britannica'}. All Rights Reserved.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    const logoLight = settings?.logo_light;

    return (
        <div className="agent-register-theme min-h-screen py-8 md:py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden transition-all duration-700">
            {/* Dynamic Premium Background */}
            <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
                <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-100/40 rounded-full blur-[120px] animate-pulse" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-blue-100/40 rounded-full blur-[120px] animate-pulse" style={{ animationDelay: '1s' }} />
                <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-[80%] h-[80%] bg-white/20 rounded-full blur-[100px]" />
            </div>

            <div className="max-w-5xl mx-auto relative z-10">
                {/* Brand Header */}
                <div className="flex flex-col items-center mb-8 animate-in fade-in slide-in-from-top-4 duration-700">
                    <div className="bg-white/80 backdrop-blur-md p-4 rounded-3xl shadow-xl border border-white/50 mb-4 hover:scale-105 transition-transform cursor-pointer" onClick={handleBack}>
                        {logoLight ? (
                            <img src={logoLight} alt="Logo" className="h-12 w-auto object-contain" />
                        ) : (
                            <div className="h-12 w-12 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg">
                                <span className="text-2xl font-black text-white">{settings.platform_name?.charAt(0)}</span>
                            </div>
                        )}
                    </div>
                    <h1 className="text-2xl md:text-3xl font-black text-gray-900 tracking-tight text-center">
                        University Admission <span className="text-indigo-600">Application</span>
                    </h1>
                    <p className="text-gray-500 text-sm font-bold tracking-widest uppercase mt-2 opacity-70 text-center max-w-2xl">
                        Please complete this form carefully. The information provided will be used for university admission processing, documentation, and registration with partner universities.
                    </p>
                </div>

                {/* Draft Info Banner - Only show draft progress, not referral */}
                {getTempStudentId() && (
                    <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-4 mb-6">
                        <div className="flex items-start gap-3">
                            <Info className="text-blue-600 mt-1 flex-shrink-0" size={20} />
                            <div className="flex-1">
                                <p className="font-semibold text-blue-900">Progress Saved</p>
                                <p className="text-sm text-blue-700">
                                    Your application will be saved automatically. {getDaysUntilExpiry()} days remaining.
                                </p>
                            </div>
                        </div>
                    </div>
                )}

                {/* Progress Steps */}
                <div className="bg-white/80 backdrop-blur-md rounded-2xl md:rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.06)] p-3 sm:p-5 md:p-6 mb-6 md:mb-8 border border-white/50 overflow-x-auto">
                    <div className="flex items-center justify-between min-w-[300px] md:min-w-0">
                        {steps.map((step, index) => (
                            <React.Fragment key={step.number}>
                                <div className="flex flex-col items-center min-w-[60px]">
                                    <div className={`w-10 h-10 md:w-14 md:h-14 rounded-full flex items-center justify-center font-black transition-all duration-500 transform ${currentStep === step.number ? 'scale-110 shadow-lg' : 'scale-100'} ${currentStep > step.number
                                        ? 'bg-green-500 text-white shadow-green-100'
                                        : currentStep === step.number
                                            ? 'bg-indigo-600 text-white ring-4 ring-indigo-50 shadow-indigo-100'
                                            : 'bg-gray-100 text-gray-400'
                                        }`}>
                                        {currentStep > step.number ? <Check size={20} /> : <step.icon size={currentStep === step.number ? 24 : 20} />}
                                    </div>
                                    <span className={`text-[9px] sm:text-[10px] md:text-xs mt-2 sm:mt-3 font-black uppercase tracking-wide md:tracking-widest whitespace-nowrap text-center leading-tight transition-colors duration-300 ${currentStep === step.number ? 'text-indigo-600' : 'text-gray-400'
                                        }`}>
                                        {step.title}
                                    </span>
                                </div>
                                {index < steps.length - 1 && (
                                    <div className={`flex-1 h-1 mx-2 md:mx-4 rounded-full transition-all duration-700 ${currentStep > step.number ? 'bg-green-500' : 'bg-gray-100'
                                        }`} />
                                )}
                            </React.Fragment>
                        ))}
                    </div>
                </div>

                {/* Form Content */}
                <div className="bg-white rounded-2xl md:rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.1)] overflow-hidden border border-gray-100 animate-in fade-in slide-in-from-bottom-4 duration-1000">
                    <div className="p-4 sm:p-6 md:p-12">
                        {/* Step 1: Personal Information */}
                        {currentStep === 1 && (
                            <div ref={generalRef}>
                                <div className="space-y-6">
                                    <div className="mb-6 sm:mb-10">
                                        <h3 className="text-xl sm:text-2xl font-black text-gray-900 flex items-center gap-2 sm:gap-3 tracking-tight">
                                            <div className="bg-indigo-50 p-2.5 sm:p-3 rounded-2xl text-indigo-600 ring-1 ring-indigo-200 shrink-0">
                                                <User size={24} className="sm:w-7 sm:h-7" />
                                            </div>
                                            Personal Information
                                        </h3>
                                        <p className="text-gray-500 text-xs sm:text-sm font-bold tracking-wide sm:tracking-widest uppercase mt-3 sm:mt-4 opacity-70">Step 1: Fill in your passport details</p>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                                        {/* First Name */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                                First Name <span className="text-red-500">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                name="firstName"
                                                placeholder="Enter first name"
                                                value={formData.firstName}
                                                onChange={handleChange}
                                                className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition ${errors.firstName ? 'border-red-500' : 'border-gray-300'}`}
                                            />
                                            {errors.firstName && <p className="text-red-500 text-xs mt-1">{errors.firstName}</p>}
                                        </div>

                                        {/* Last Name */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                Last Name <span className="text-red-500">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                name="lastName"
                                                placeholder="Enter last name"
                                                value={formData.lastName}
                                                onChange={handleChange}
                                                className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition ${errors.lastName ? 'border-red-500' : 'border-gray-300'}`}
                                            />
                                            {errors.lastName && <p className="text-red-500 text-xs mt-1">{errors.lastName}</p>}
                                        </div>

                                        {/* Email */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                Email Address <span className="text-red-500">*</span>
                                            </label>
                                            <input
                                                type="email"
                                                name="email"
                                                placeholder="student@example.com"
                                                value={formData.email}
                                                onChange={handleChange}
                                                className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition ${errors.email ? 'border-red-500' : 'border-gray-300'}`}
                                            />
                                            {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}
                                        </div>

                                        {/* Mobile Number */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                Mobile Number <span className="text-red-500">*</span>
                                            </label>
                                            <div className="flex gap-2">
                                                <div className="w-[110px] md:w-[140px]">
                                                    <SearchableSelect
                                                        options={phoneCode.map(c => ({ label: `+${c.phonecode}`, value: c.phonecode }))}
                                                        value={formData.c_code}
                                                        onChange={(val) => handleChange({ target: { name: 'c_code', value: val } })}
                                                        placeholder="+91"
                                                        searchPlaceholder="Search code..."
                                                    />
                                                </div>
                                                <div className="flex-1">
                                                    <input
                                                        type="tel"
                                                        name="mobile"
                                                        placeholder="Enter mobile number"
                                                        value={formData.mobile}
                                                        onChange={handleChange}
                                                        className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.mobile ? 'border-red-500' : 'border-gray-300'
                                                            }`}
                                                    />
                                                </div>
                                            </div>
                                            {errors.mobile && <p className="text-red-500 text-xs mt-1">{errors.mobile}</p>}
                                        </div>

                                        {/* Father Name */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                Father's Name
                                            </label>
                                            <input
                                                type="text"
                                                name="father"
                                                placeholder="Enter father's name"
                                                value={formData.father}
                                                onChange={handleChange}
                                                className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                            />
                                        </div>

                                        {/* Mother Name */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                Mother's Name
                                            </label>
                                            <input
                                                type="text"
                                                name="mother"
                                                placeholder="Enter mother's name"
                                                value={formData.mother}
                                                onChange={handleChange}
                                                className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                            />
                                        </div>

                                        {/* Date of Birth */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                Date of Birth
                                            </label>
                                            <input
                                                type="date"
                                                max="9999-12-31"
                                                name="dob"
                                                value={formData.dob}
                                                onChange={handleChange}
                                                className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.dob ? 'border-red-500' : 'border-gray-300'}`}
                                            />
                                            {errors.dob && <p className="text-red-500 text-xs mt-1">{errors.dob}</p>}
                                        </div>

                                        {/* First Language */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                First Language
                                            </label>
                                            <input
                                                type="text"
                                                name="first_language"
                                                placeholder="e.g., English, Hindi"
                                                value={formData.first_language}
                                                onChange={handleChange}
                                                className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                            />
                                        </div>

                                        {/* Nationality */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                Country of Citizenship
                                            </label>
                                            <select
                                                name="nationality"
                                                value={formData.nationality}
                                                onChange={handleChange}
                                                className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition ${errors.nationality ? 'border-red-500' : 'border-gray-300'}`}
                                            >
                                                <option value="">Select country</option>
                                                {countriesData.map((country) => (
                                                    <option key={country.code} value={country.name}>
                                                        {country.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        {/* Passport Number */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                Passport Number
                                            </label>
                                            <input
                                                type="text"
                                                name="passport_number"
                                                placeholder="Enter passport number"
                                                value={formData.passport_number}
                                                onChange={handleChange}
                                                className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                            />
                                        </div>

                                        {/* Passport Expiry */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                Passport Expiry Date
                                            </label>
                                            <input
                                                type="date"
                                                max="9999-12-31"
                                                name="passport_expiry"
                                                value={formData.passport_expiry}
                                                onChange={handleChange}
                                                className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.passport_expiry ? 'border-red-500' : 'border-gray-300'}`}
                                            />
                                            {errors.passport_expiry && <p className="text-red-500 text-xs mt-1">{errors.passport_expiry}</p>}
                                        </div>

                                        {/* Marital Status */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                Marital Status
                                            </label>
                                            <select
                                                name="marital_status"
                                                value={formData.marital_status}
                                                onChange={handleChange}
                                                className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                            >
                                                <option value="Single">Single</option>
                                                <option value="Married">Married</option>
                                                <option value="Divorced">Divorced</option>
                                            </select>
                                        </div>

                                        {/* Gender */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                Gender
                                            </label>
                                            <select
                                                name="gender"
                                                value={formData.gender}
                                                onChange={handleChange}
                                                className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                            >
                                                <option value="Male">Male</option>
                                                <option value="Female">Female</option>
                                                <option value="Other">Other</option>
                                            </select>
                                        </div>

                                        {/* Address Section */}
                                        <div className="col-span-1 md:col-span-2">
                                            <h4 className="text-lg font-semibold text-gray-800 mb-4">Address Details</h4>
                                        </div>

                                        {/* Home Address */}
                                        <div className="col-span-1 md:col-span-2">
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                Home Address
                                            </label>
                                            <input
                                                type="text"
                                                name="home_address"
                                                placeholder="Enter complete address"
                                                value={formData.home_address}
                                                onChange={handleChange}
                                                className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                            />
                                        </div>

                                        {/* City */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                City
                                            </label>
                                            <input
                                                type="text"
                                                name="city"
                                                placeholder="Enter city"
                                                value={formData.city}
                                                onChange={handleChange}
                                                className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                            />
                                        </div>

                                        {/* Country */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                Country
                                            </label>
                                            <select
                                                name="country"
                                                value={formData.country}
                                                onChange={handleChange}
                                                className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                            >
                                                <option value="">Select country</option>
                                                {countriesData.map((country) => (
                                                    <option key={country.code} value={country.name}>
                                                        {country.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        {/* State */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                State/Province
                                            </label>
                                            {formData.country === 'India' ? (
                                                <select
                                                    name="state"
                                                    value={formData.state}
                                                    onChange={handleChange}
                                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                                >
                                                    <option value="" disabled hidden>Select State *</option>
                                                    {INDIAN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                                                </select>
                                            ) : (
                                                <input
                                                    type="text"
                                                    name="state"
                                                    placeholder="Enter state"
                                                    value={formData.state}
                                                    onChange={handleChange}
                                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                                />
                                            )}
                                        </div>

                                        {/* Zipcode */}
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                                Pincode
                                            </label>
                                            <input
                                                type="text"
                                                name="zipcode"
                                                placeholder="Enter postal code"
                                                value={formData.zipcode}
                                                onChange={handleChange}
                                                className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                            />
                                        </div>
                                    </div>

                                    {/* NEW: Email Verification Component */}
                                    {formData.email && !emailVerified && (
                                        <EmailVerification
                                            email={formData.email}
                                            onVerified={() => setEmailVerified(true)}
                                        />
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Step 2: Education - Will continue in next message due to length */}
                        {currentStep === 2 && (
                            <div ref={educationRef}>
                                <div className="mb-6 sm:mb-10">
                                    <h3 className="text-xl sm:text-2xl font-black text-gray-900 flex items-center gap-2 sm:gap-3 tracking-tight">
                                        <div className="bg-indigo-50 p-2.5 sm:p-3 rounded-2xl text-indigo-600 ring-1 ring-indigo-200 shrink-0">
                                            <GraduationCap size={24} className="sm:w-7 sm:h-7" />
                                        </div>
                                        Education History
                                    </h3>
                                    <p className="text-gray-500 text-xs sm:text-sm font-bold tracking-wide sm:tracking-widest uppercase mt-3 sm:mt-4 opacity-70">Step 2: Provide your education details</p>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    {/* Similar fields as CreateStudent form */}
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Country of Education
                                        </label>
                                        <select
                                            name="education_country"
                                            value={formData.education_country}
                                            onChange={handleChange}
                                            className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.education_country ? 'border-red-500' : 'border-gray-300'}`}
                                        >
                                            <option value="">Select country</option>
                                            {countriesData.map((country) => (
                                                <option key={country.code} value={country.name}>
                                                    {country.name}
                                                </option>
                                            ))}
                                        </select>
                                        {errors.education_country && <p className="text-red-500 text-xs mt-1">{errors.education_country}</p>}
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Highest Level of Education
                                        </label>
                                        <select
                                            name="highest_level"
                                            value={formData.highest_level}
                                            onChange={handleChange}
                                            className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.highest_level ? 'border-red-500' : 'border-gray-300'}`}
                                        >
                                            <option value="">Select level</option>
                                            <option>Under-Graduate</option>
                                            <option>Post-Graduate</option>
                                            <option>Diploma</option>
                                        </select>
                                        {errors.highest_level && <p className="text-red-500 text-xs mt-1">{errors.highest_level}</p>}
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Grading Scheme
                                        </label>
                                        <select
                                            name="grading_scheme"
                                            value={formData.grading_scheme}
                                            onChange={handleChange}
                                            className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.grading_scheme ? 'border-red-500' : 'border-gray-300'}`}
                                        >
                                            <option value="">Select scheme</option>
                                            <option>Percentage</option>
                                            <option>CGPA</option>
                                            <option>GPA</option>
                                        </select>
                                        {errors.grading_scheme && <p className="text-red-500 text-xs mt-1">{errors.grading_scheme}</p>}
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Grade Average/Score
                                        </label>
                                        <input
                                            type="text"
                                            name="grade_average"
                                            placeholder="e.g., 85%, 8.5 CGPA"
                                            value={formData.grade_average}
                                            onChange={handleChange}
                                            className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.grade_average ? 'border-red-500' : 'border-gray-300'}`}
                                        />
                                        {errors.grade_average && <p className="text-red-500 text-xs mt-1">{errors.grade_average}</p>}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Step 3: Test Scores */}
                        {currentStep === 3 && (
                            <div ref={testScoresRef}>
                                <div className="mb-6 sm:mb-10">
                                    <h3 className="text-xl sm:text-2xl font-black text-gray-900 flex items-center gap-2 sm:gap-3 tracking-tight">
                                        <div className="bg-indigo-50 p-2.5 sm:p-3 rounded-2xl text-indigo-600 ring-1 ring-indigo-200 shrink-0">
                                            <FileText size={24} className="sm:w-7 sm:h-7" />
                                        </div>
                                        Test Scores
                                    </h3>
                                    <p className="text-gray-500 text-xs sm:text-sm font-bold tracking-wide sm:tracking-widest uppercase mt-3 sm:mt-4 opacity-70">Step 3: Enter English proficiency exam scores</p>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 md:gap-6">
                                    <div className="sm:col-span-1 md:col-span-1">
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            English Exam Type
                                        </label>
                                        <select
                                            name="exam_type"
                                            value={formData.exam_type}
                                            onChange={handleChange}
                                            className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.exam_type ? 'border-red-500' : 'border-gray-300'}`}
                                        >
                                            <option value="">Select exam</option>
                                            <option>IELTS</option>
                                            <option>TOEFL</option>
                                            <option>PTE</option>
                                            <option>Duolingo</option>
                                        </select>
                                        {errors.exam_type && <p className="text-red-500 text-xs mt-1">{errors.exam_type}</p>}
                                    </div>

                                    <div className="sm:col-span-2 md:col-span-2">
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Exam Date
                                        </label>
                                        <input
                                            type="date"
                                            max="9999-12-31"
                                            name="exam_date"
                                            value={formData.exam_date}
                                            onChange={handleChange}
                                            className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.exam_date ? 'border-red-500' : 'border-gray-300'}`}
                                        />
                                        {errors.exam_date && <p className="text-red-500 text-xs mt-1">{errors.exam_date}</p>}
                                    </div>

                                    {/* Score boxes — 2 per row on mobile, 3 per row on desktop */}
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Listening Score
                                        </label>
                                        <input
                                            type="text"
                                            name="listening_score"
                                            placeholder="0.0"
                                            value={formData.listening_score}
                                            onChange={handleChange}
                                            className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.listening_score ? 'border-red-500' : 'border-gray-300'}`}
                                        />
                                        {errors.listening_score && <p className="text-red-500 text-xs mt-1">{errors.listening_score}</p>}
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Reading Score
                                        </label>
                                        <input
                                            type="text"
                                            name="reading_score"
                                            placeholder="0.0"
                                            value={formData.reading_score}
                                            onChange={handleChange}
                                            className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.reading_score ? 'border-red-500' : 'border-gray-300'}`}
                                        />
                                        {errors.reading_score && <p className="text-red-500 text-xs mt-1">{errors.reading_score}</p>}
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Writing Score
                                        </label>
                                        <input
                                            type="text"
                                            name="writing_score"
                                            placeholder="0.0"
                                            value={formData.writing_score}
                                            onChange={handleChange}
                                            className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.writing_score ? 'border-red-500' : 'border-gray-300'}`}
                                        />
                                        {errors.writing_score && <p className="text-red-500 text-xs mt-1">{errors.writing_score}</p>}
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Speaking Score
                                        </label>
                                        <input
                                            type="text"
                                            name="speaking_score"
                                            placeholder="0.0"
                                            value={formData.speaking_score}
                                            onChange={handleChange}
                                            className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.speaking_score ? 'border-red-500' : 'border-gray-300'}`}
                                        />
                                        {errors.speaking_score && <p className="text-red-500 text-xs mt-1">{errors.speaking_score}</p>}
                                    </div>

                                    <div className="sm:col-span-2 md:col-span-2">
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Overall Score
                                        </label>
                                        <input
                                            type="text"
                                            name="overall_score"
                                            placeholder="0.0"
                                            value={formData.overall_score}
                                            onChange={handleChange}
                                            className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.overall_score ? 'border-red-500' : 'border-gray-300'}`}
                                        />
                                        {errors.overall_score && <p className="text-red-500 text-xs mt-1">{errors.overall_score}</p>}
                                    </div>
                                </div>

                            </div>
                        )}

                        {/* Step 4: Background */}
                        {currentStep === 4 && (
                            <div ref={backgroundRef}>
                                <div className="mb-6 sm:mb-10">
                                    <h3 className="text-xl sm:text-2xl font-black text-gray-900 flex items-center gap-2 sm:gap-3 tracking-tight">
                                        <div className="bg-indigo-50 p-2.5 sm:p-3 rounded-2xl text-indigo-600 ring-1 ring-indigo-200 shrink-0">
                                            <Info size={24} className="sm:w-7 sm:h-7" />
                                        </div>
                                        Background Information
                                    </h3>
                                    <p className="text-gray-500 text-xs sm:text-sm font-bold tracking-wide sm:tracking-widest uppercase mt-3 sm:mt-4 opacity-70">Step 4: Provide additional background details</p>
                                </div>
                                <div className="space-y-6">
                                    <div>
                                        <label className="block font-medium text-gray-700 mb-2">
                                            Visa Refusal History?
                                        </label>
                                        <select
                                            name="visa_refusal"
                                            value={formData.visa_refusal}
                                            onChange={handleChange}
                                            className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.visa_refusal ? 'border-red-500' : 'border-gray-300'}`}
                                        >
                                            <option value="">Select</option>
                                            <option value="YES">Yes</option>
                                            <option value="NO">No</option>
                                        </select>
                                        {errors.visa_refusal && <p className="text-red-500 text-xs mt-1">{errors.visa_refusal}</p>}
                                    </div>

                                    <div>
                                        <label className="block font-medium text-gray-700 mb-2">
                                            Valid Study Permit?
                                        </label>
                                        <select
                                            name="study_permit"
                                            value={formData.study_permit}
                                            onChange={handleChange}
                                            className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.study_permit ? 'border-red-500' : 'border-gray-300'}`}
                                        >
                                            <option value="">Select</option>
                                            <option value="YES">Yes</option>
                                            <option value="NO">No</option>
                                        </select>
                                        {errors.study_permit && <p className="text-red-500 text-xs mt-1">{errors.study_permit}</p>}
                                    </div>

                                    <div>
                                        <label className="block font-medium text-gray-700 mb-2">
                                            Additional Details
                                        </label>
                                        <textarea
                                            name="background_details"
                                            rows="4"
                                            placeholder="Any additional information about your background..."
                                            value={formData.background_details}
                                            onChange={handleChange}
                                            className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                        ></textarea>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Step 5: Documents */}
                        {currentStep === 5 && (
                            <div ref={documentsRef}>
                                <div className="mb-6 sm:mb-10">
                                    <h3 className="text-xl sm:text-2xl font-black text-gray-900 flex items-center gap-2 sm:gap-3 tracking-tight">
                                        <div className="bg-indigo-50 p-2.5 sm:p-3 rounded-2xl text-indigo-600 ring-1 ring-indigo-200 shrink-0">
                                            <UploadCloud size={24} className="sm:w-7 sm:h-7" />
                                        </div>
                                        Documents Upload
                                    </h3>
                                    <p className="text-gray-500 text-xs sm:text-sm font-bold tracking-wide sm:tracking-widest uppercase mt-3 sm:mt-4 opacity-70">Step 5: Upload required documents and ID proof</p>
                                </div>

                                {/* ID Details Section Removed */}

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                    {/* Student Photo */}
                                    <DocumentUpload
                                        label="Student Photo"
                                        documentType="photo"
                                        description="Recent passport size photograph (JPG/PNG)"
                                        tempId={getTempStudentId()}
                                        currentUrl={getDocumentUrl('photo')}
                                        onFileSelect={(file) => handleFileSelection('photo', file)}
                                        autoUpload={false}
                                        acceptedTypes="image/*"
                                        required={true}
                                    />

                                    {/* ID Proof Upload */}
                                    <DocumentUpload
                                        label="Identity Proof"
                                        documentType="identity_proof"
                                        description="Scanned copy of the selected ID proof"
                                        tempId={getTempStudentId()}
                                        currentUrl={getDocumentUrl('identity_proof')}
                                        onFileSelect={(file) => handleFileSelection('identity_proof', file)}
                                        autoUpload={false}
                                        acceptedTypes="image/*,.pdf"
                                        required={true}
                                    />

                                    {/* 10th Marksheet */}
                                    <DocumentUpload
                                        label="10th Marksheet"
                                        documentType="marksheet_10"
                                        description="Class 10th marksheet or certificate"
                                        tempId={getTempStudentId()}
                                        currentUrl={getDocumentUrl('marksheet_10')}
                                        onFileSelect={(file) => handleFileSelection('marksheet_10', file)}
                                        autoUpload={false}
                                        acceptedTypes="image/*,.pdf"
                                        required={true}
                                    />

                                    {/* 12th Marksheet */}
                                    <DocumentUpload
                                        label="12th Marksheet"
                                        documentType="marksheet_12"
                                        description="Class 12th marksheet or certificate"
                                        tempId={getTempStudentId()}
                                        currentUrl={getDocumentUrl('marksheet_12')}
                                        onFileSelect={(file) => handleFileSelection('marksheet_12', file)}
                                        autoUpload={false}
                                        acceptedTypes="image/*,.pdf"
                                        required={true}
                                    />

                                    {/* Resume/CV */}
                                    <DocumentUpload
                                        label="Resume / CV"
                                        documentType="resume"
                                        description="Updated resume in PDF format only"
                                        tempId={getTempStudentId()}
                                        currentUrl={getDocumentUrl('resume')}
                                        onFileSelect={(file) => handleFileSelection('resume', file)}
                                        autoUpload={false}
                                        acceptedTypes=".pdf"
                                        required={true}
                                    />

                                    {/* Degree Certificate (Optional) */}
                                    <DocumentUpload
                                        label="Degree Certificate"
                                        documentType="degree_certificate"
                                        description="Bachelor's/Master's certificate (PDF only)"
                                        tempId={getTempStudentId()}
                                        currentUrl={getDocumentUrl('degree_certificate')}
                                        onFileSelect={(file) => handleFileSelection('degree_certificate', file)}
                                        autoUpload={false}
                                        acceptedTypes=".pdf"
                                    />
                                </div>
                            </div>
                        )}


                        {/* Navigation Buttons */}
                        <div className="mt-8 pt-6 border-t border-gray-100">
                            {/* Mobile: stack vertically | Desktop: side by side */}
                            <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-3">
                                {/* Previous Button */}
                                <button
                                    onClick={handlePrevious}
                                    disabled={currentStep === 1 || loading}
                                    className={`flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3 rounded-xl font-medium transition-all ${currentStep === 1
                                        ? 'text-gray-300 bg-gray-50 cursor-not-allowed'
                                        : 'text-gray-600 hover:bg-gray-100 border border-gray-200'
                                        }`}
                                >
                                    <ArrowLeft size={18} />
                                    Previous
                                </button>

                                {/* Right side: Save Draft + Next/Submit */}
                                <div className="flex flex-col sm:flex-row gap-3">
                                    <button
                                        onClick={handleSaveStep}
                                        disabled={loading}
                                        className="flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3 rounded-xl font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 transition-all border border-indigo-200"
                                    >
                                        <Save size={18} />
                                        Save Draft
                                    </button>

                                    {currentStep === 5 ? (
                                        <button
                                            onClick={handleFinalSubmit}
                                            disabled={loading}
                                            className="flex items-center justify-center gap-2 w-full sm:w-auto px-8 py-3 rounded-xl font-medium text-white bg-green-600 hover:bg-green-700 shadow-lg shadow-green-200 transition-all"
                                        >
                                            {loading ? (
                                                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                            ) : (
                                                <>
                                                    Complete Registration
                                                    <Check size={18} />
                                                </>
                                            )}
                                        </button>
                                    ) : (
                                        <button
                                            onClick={handleNext}
                                            disabled={loading}
                                            className="flex items-center justify-center gap-2 w-full sm:w-auto px-8 py-3 rounded-xl font-medium text-white bg-indigo-600 hover:bg-indigo-700 shadow-lg shadow-indigo-200 transition-all"
                                        >
                                            {loading ? (
                                                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                            ) : (
                                                <>
                                                    Next Step
                                                    <ArrowRight size={18} />
                                                </>
                                            )}
                                        </button>
                                    )}
                                </div>
                            </div>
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
    w-full px-4 py-2 text-sm bg-white border-2 ${error ? 'border-red-500' : 'border-gray-200 hover:border-indigo-300'}
    rounded-xl focus:ring-4 focus:ring-indigo-500/5 focus:border-indigo-500
    transition-all outline-none font-bold text-gray-700 placeholder:text-gray-400 placeholder:font-medium
`;

export default PublicStudentRegistration;
