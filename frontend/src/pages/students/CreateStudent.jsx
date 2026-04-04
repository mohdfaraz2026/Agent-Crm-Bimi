import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { ArrowLeft, Save, ArrowRight, Check } from 'lucide-react';
import { useToast } from '../../components/ui/toast';
import {
    validateStudentStep1,
    validateStudentStep2,
    validateStudentStep3,
    validateStudentStep4,
    NEED_STU_CREATE_VALIDATION
} from '../../utils/validation/student/studentValidation';

const CreateStudent = () => {
    const navigate = useNavigate();
    const toast = useToast();
    const { user } = useSelector((state) => state.auth);
    const [currentStep, setCurrentStep] = useState(1);
    const generalRef = useRef(null);
    const educationRef = useRef(null);
    const testScoresRef = useRef(null);
    const backgroundRef = useRef(null);

    const [formData, setFormData] = useState({
        // Personal Information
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
        country: '',
        zipcode: '',
        home_contact_number: '',
        referredBy: user?.id || user?._id || user?.email,
        // Education
        education_country: '',
        highest_level: '',
        grading_scheme: '',
        grade_average: '',
        qualifications: [
            { qualification: '10th', board: '', year: '', physics: '', chemistry: '', biology: '', score: '', percentile: '', overallResult: '' },
            { qualification: '12th', board: '', year: '', physics: '', chemistry: '', biology: '', score: '', percentile: '', overallResult: '' },
            { qualification: 'NEET', board: 'NEET', year: '', physics: '', chemistry: '', biology: '', score: '', percentile: '', overallResult: '' },
            { qualification: 'Other', board: '', year: '', physics: '', chemistry: '', biology: '', score: '', percentile: '', overallResult: '' },
        ],
        // Test Scores
        exam_type: '',
        exam_date: '',
        listening_score: '',
        reading_score: '',
        writing_score: '',
        speaking_score: '',
        overall_score: '',
        // Background
        visa_refusal: '',
        study_permit: '',
        background_details: '',
    });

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

        setFormData({ ...formData, [name]: value });
    };

    const handleQualificationChange = (index, field, value) => {
        const updatedQualifications = [...formData.qualifications];
        updatedQualifications[index][field] = value;
        setFormData({ ...formData, qualifications: updatedQualifications });
    };

    const handleSaveStep = async () => {
        // Validate current step before saving
        const validators = [
            validateStudentStep1,
            validateStudentStep2,
            validateStudentStep3,
            validateStudentStep4,
        ];
        // Pass user role for conditional validation
        const errors = validators[currentStep - 1](formData, user?.role);
        if (Object.keys(errors).length > 0) {
            toast.error(Object.values(errors)[0]);
            return false;
        }
        toast.success(`Step ${currentStep} saved successfully!`);
        return true;
    };

    const handleNext = async () => {
        const valid = await handleSaveStep();
        if (!valid) return;
        if (currentStep < 4) {
            setCurrentStep(currentStep + 1);
        }
    };

    const handlePrevious = () => {
        if (currentStep > 1) {
            setCurrentStep(currentStep - 1);
        }
    };

    const handleFinalSubmit = async () => {
        const valid = await handleSaveStep();
        if (!valid) return;
        toast.success('Student created successfully!');
        setTimeout(() => {
            navigate('/students');
        }, 1500);
    };

    // Logic for Relaxed Validation (Admin/Counsellor only need First Name & Email)
    const normalizedRole = user?.role?.toString().toUpperCase();
    const isAdminRole = ['ADMIN', 'SUPER_ADMIN', 'COUNSELLOR'].includes(normalizedRole);
    const isRelaxed = !NEED_STU_CREATE_VALIDATION && isAdminRole;

    const isFieldRequired = (fieldName) => {
        if (isRelaxed) {
            return ['firstName', 'email'].includes(fieldName);
        }
        // Default required fields for Agents/Students/Strict Mode
        return ['firstName', 'lastName', 'email', 'mobile'].includes(fieldName);
    };

    // Static data
    const countriesData = [
        { code: 'IN', name: 'INDIA' },
        { code: 'US', name: 'UNITED STATES' },
        { code: 'GB', name: 'UNITED KINGDOM' },
        { code: 'CA', name: 'CANADA' },
        { code: 'AU', name: 'AUSTRALIA' },
    ];

    const phoneCode = [
        { phonecode: '1' },
        { phonecode: '7' },
        { phonecode: '44' },
        { phonecode: '61' },
        { phonecode: '91' },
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

    const steps = [
        { number: 1, title: 'Personal Info' },
        { number: 2, title: 'Education' },
        { number: 3, title: 'Test Scores' },
        { number: 4, title: 'Background' },
    ];

    return (
        <div className="p-8 bg-gradient-to-br from-gray-50 to-gray-100 min-h-screen">
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => navigate('/students')}
                        className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
                    >
                        <ArrowLeft size={24} className="text-gray-700" />
                    </button>
                    <div>
                        <h1 className="text-3xl font-bold text-gray-900">Create New Student</h1>
                        <p className="text-gray-600 text-sm mt-1">Step {currentStep} of 4 - {steps[currentStep - 1].title}</p>
                    </div>
                </div>
            </div>

            {/* Progress Steps */}
            <div className="bg-white rounded-2xl shadow-lg p-6 mb-6">
                <div className="flex items-center justify-between">
                    {steps.map((step, index) => (
                        <React.Fragment key={step.number}>
                            <div className="flex flex-col items-center">
                                <div className={`w-12 h-12 rounded-full flex items-center justify-center font-semibold transition-all ${currentStep > step.number
                                    ? 'bg-green-500 text-white'
                                    : currentStep === step.number
                                        ? 'bg-indigo-600 text-white ring-4 ring-indigo-200'
                                        : 'bg-gray-200 text-gray-500'
                                    }`}>
                                    {currentStep > step.number ? <Check size={20} /> : step.number}
                                </div>
                                <span className={`text-sm mt-2 font-medium ${currentStep === step.number ? 'text-indigo-600' : 'text-gray-500'
                                    }`}>
                                    {step.title}
                                </span>
                            </div>
                            {index < steps.length - 1 && (
                                <div className={`flex-1 h-1 mx-4 rounded transition-all ${currentStep > step.number ? 'bg-green-500' : 'bg-gray-200'
                                    }`} />
                            )}
                        </React.Fragment>
                    ))}
                </div>
            </div>

            {/* Form Content */}
            <div className="bg-white rounded-2xl shadow-lg p-8">
                {/* Step 1: Personal Information */}
                {currentStep === 1 && (
                    <div ref={generalRef}>
                        <div className="mb-6">
                            <h3 className="text-2xl font-semibold text-indigo-700">👤 Personal Information</h3>
                            <p className="text-gray-500 text-sm mt-1">Fill in the student's personal and passport details</p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* First Name */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    First Name {isFieldRequired('firstName') && <span className="text-red-500">*</span>}
                                </label>
                                <input
                                    type="text"
                                    name="firstName"
                                    placeholder="Enter first name"
                                    value={formData.firstName}
                                    onChange={handleChange}
                                    required={isFieldRequired('firstName')}
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
                                />
                            </div>

                            {/* Last Name */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Last Name {isFieldRequired('lastName') && <span className="text-red-500">*</span>}
                                </label>
                                <input
                                    type="text"
                                    name="lastName"
                                    placeholder="Enter last name"
                                    value={formData.lastName}
                                    onChange={handleChange}
                                    required={isFieldRequired('lastName')}
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
                                />
                            </div>

                            {/* Email */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Email Address {isFieldRequired('email') && <span className="text-red-500">*</span>}
                                </label>
                                <input
                                    type="email"
                                    name="email"
                                    placeholder="student@example.com"
                                    value={formData.email}
                                    onChange={handleChange}
                                    required={isFieldRequired('email')}
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
                                />
                            </div>

                            {/* Mobile Number */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Mobile Number {isFieldRequired('mobile') && <span className="text-red-500">*</span>}
                                </label>
                                <div className="flex">
                                    <select
                                        name="c_code"
                                        value={formData.c_code}
                                        onChange={handleChange}
                                        required={isFieldRequired('mobile')}
                                        className="border border-gray-300 rounded-l-lg p-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
                                    >
                                        <option value="">Code</option>
                                        {phoneCode.map((code, idx) => (
                                            <option key={idx} value={code.phonecode}>
                                                +{code.phonecode}
                                            </option>
                                        ))}
                                    </select>
                                    <input
                                        type="text"
                                        name="mobile"
                                        placeholder="Enter mobile number"
                                        value={formData.mobile}
                                        onChange={handleChange}
                                        required={isFieldRequired('mobile')}
                                        className="border border-gray-300 rounded-r-lg p-3 w-full focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
                                    />
                                </div>
                            </div>

                            {/* Auto-Referred By Display */}
                            <div className="col-span-2 bg-indigo-50 border-2 border-indigo-200 rounded-lg p-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-sm font-medium text-gray-600 mb-1">Referred By (Auto-assigned)</p>
                                        <p className="text-lg font-semibold text-indigo-700">
                                            {user?.name || user?.email || formData.referredBy || 'Loading...'}
                                        </p>
                                        <p className="text-xs text-gray-500 mt-1">Students created manually are automatically referred by you</p>
                                    </div>
                                    <div className="bg-indigo-600 text-white rounded-full px-4 py-2 text-sm font-medium">
                                        SELF
                                    </div>
                                </div>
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
                                    name="dob"
                                    value={formData.dob}
                                    onChange={handleChange}
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                />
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
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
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
                                    name="passport_expiry"
                                    value={formData.passport_expiry}
                                    onChange={handleChange}
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                />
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
                        </div>

                        {/* Address Section */}
                        <div className="mt-8">
                            <h3 className="text-xl font-semibold text-indigo-700 mb-4">📍 Address Details</h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Home Address */}
                                <div className="col-span-2">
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

                                {/* State */}
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2">
                                        State/Province
                                    </label>
                                    <select
                                        name="state"
                                        value={formData.state}
                                        onChange={handleChange}
                                        className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                    >
                                        <option value="">Select State</option>
                                        {states.map(s => <option key={s} value={s}>{s}</option>)}
                                    </select>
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

                                {/* Zipcode */}
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2">
                                        Postal/Zip Code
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
                        </div>
                    </div>
                )}

                {/* Step 2: Education */}
                {currentStep === 2 && (
                    <div ref={educationRef}>
                        <div className="mb-6">
                            <h3 className="text-2xl font-semibold text-indigo-700">🎓 Education History</h3>
                            <p className="text-gray-500 text-sm mt-1">Provide the student's education details</p>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                            {/* Education Country */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Country of Education
                                </label>
                                <select
                                    name="education_country"
                                    value={formData.education_country}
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

                            {/* Grading Scheme */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Grading Scheme
                                </label>
                                <select
                                    name="grading_scheme"
                                    value={formData.grading_scheme}
                                    onChange={handleChange}
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                >
                                    <option value="">Select scheme</option>
                                    <option>Percentage</option>
                                    <option>CGPA</option>
                                    <option>GPA</option>
                                </select>
                            </div>

                            {/* Grade Average */}
                            <div className="md:col-span-2">
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Grade Average/Score (Overall)
                                </label>
                                <input
                                    type="text"
                                    name="grade_average"
                                    placeholder="e.g., 85% or 8.5 CGPA"
                                    value={formData.grade_average}
                                    onChange={handleChange}
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                />
                            </div>
                        </div>

                        {/* Qualifications Entry Table */}
                        <div className="mt-8">
                            <div className="flex items-center gap-2 mb-4">
                                <div className="w-1.5 h-6 bg-indigo-600 rounded-full"></div>
                                <h4 className="font-bold text-gray-800 tracking-tight">Academic History Table</h4>
                            </div>
                            
                            <div className="overflow-hidden border border-gray-200 rounded-2xl shadow-sm bg-white">
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className="bg-gray-50 border-b border-gray-200">
                                            <tr className="text-[11px] font-black text-gray-400 uppercase tracking-widest">
                                                <th className="px-6 py-4 border-r">Qualification</th>
                                                <th className="px-4 py-4 min-w-[150px]">Board / Exam Name</th>
                                                <th className="px-4 py-4 text-center">Year</th>
                                                <th className="px-2 py-4 text-center">Physics</th>
                                                <th className="px-2 py-4 text-center">Chem</th>
                                                <th className="px-2 py-4 text-center">Bio</th>
                                                <th className="px-4 py-4 min-w-[120px]">Score/Total</th>
                                                <th className="px-2 py-4 text-center">%tile</th>
                                                <th className="px-4 py-4 min-w-[150px]">Final Result</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {formData.qualifications.map((row, index) => (
                                                <tr key={index} className="hover:bg-indigo-50/20 transition-colors">
                                                    <td className="px-6 py-4 font-bold text-gray-900 bg-gray-50/30 border-r">
                                                        {row.qualification}
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <input
                                                            type="text"
                                                            value={row.board}
                                                            onChange={(e) => handleQualificationChange(index, 'board', e.target.value)}
                                                            className="w-full bg-indigo-50/30 border border-transparent focus:border-indigo-500 focus:bg-white rounded-lg px-2 py-1.5 transition outline-none text-xs"
                                                            placeholder="State Board / CBSE"
                                                        />
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <input
                                                            type="text"
                                                            value={row.year}
                                                            onChange={(e) => handleQualificationChange(index, 'year', e.target.value)}
                                                            className="w-16 bg-indigo-50/30 border border-transparent focus:border-indigo-500 focus:bg-white rounded-lg px-1 py-1.5 transition text-center outline-none text-xs"
                                                            placeholder="2023"
                                                        />
                                                    </td>
                                                    <td className="px-2 py-3">
                                                        {(row.qualification !== 'Other') ? (
                                                            <input
                                                                type="text"
                                                                value={row.physics}
                                                                onChange={(e) => handleQualificationChange(index, 'physics', e.target.value)}
                                                                className="w-12 bg-indigo-50/30 border border-transparent focus:border-indigo-500 focus:bg-white rounded-lg px-1 py-1.5 transition text-center outline-none text-xs"
                                                                placeholder="–"
                                                            />
                                                        ) : <div className="text-gray-300 text-center select-none">—</div>}
                                                    </td>
                                                    <td className="px-2 py-3">
                                                        {(row.qualification !== 'Other') ? (
                                                            <input
                                                                type="text"
                                                                value={row.chemistry}
                                                                onChange={(e) => handleQualificationChange(index, 'chemistry', e.target.value)}
                                                                className="w-12 bg-indigo-50/30 border border-transparent focus:border-indigo-500 focus:bg-white rounded-lg px-1 py-1.5 transition text-center outline-none text-xs"
                                                                placeholder="–"
                                                            />
                                                        ) : <div className="text-gray-300 text-center select-none">—</div>}
                                                    </td>
                                                    <td className="px-2 py-3">
                                                        {(row.qualification !== 'Other') ? (
                                                            <input
                                                                type="text"
                                                                value={row.biology}
                                                                onChange={(e) => handleQualificationChange(index, 'biology', e.target.value)}
                                                                className="w-12 bg-indigo-50/30 border border-transparent focus:border-indigo-500 focus:bg-white rounded-lg px-1 py-1.5 transition text-center outline-none text-xs"
                                                                placeholder="–"
                                                            />
                                                        ) : <div className="text-gray-300 text-center select-none">—</div>}
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <input
                                                            type="text"
                                                            value={row.score}
                                                            onChange={(e) => handleQualificationChange(index, 'score', e.target.value)}
                                                            className="w-full bg-indigo-50/30 border border-transparent focus:border-indigo-500 focus:bg-white rounded-lg px-2 py-1.5 transition outline-none text-xs"
                                                            placeholder={row.qualification === 'NEET' ? "650/720" : "Score"}
                                                        />
                                                    </td>
                                                    <td className="px-2 py-3">
                                                        {row.qualification !== 'Other' ? (
                                                            <input
                                                                type="text"
                                                                value={row.percentile}
                                                                onChange={(e) => handleQualificationChange(index, 'percentile', e.target.value)}
                                                                className="w-12 bg-indigo-50/30 border border-transparent focus:border-indigo-500 focus:bg-white rounded-lg px-1 py-1.5 transition text-center outline-none text-xs text-indigo-700 font-bold"
                                                                placeholder="%"
                                                            />
                                                        ) : <div className="text-gray-300 text-center select-none">—</div>}
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <input
                                                            type="text"
                                                            value={row.overallResult}
                                                            onChange={(e) => handleQualificationChange(index, 'overallResult', e.target.value)}
                                                            className="w-full bg-indigo-50/30 border border-transparent focus:border-indigo-500 focus:bg-white rounded-lg px-2 py-1.5 transition outline-none text-xs font-medium"
                                                            placeholder="Pass / Fail / Awaited"
                                                        />
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Step 3: Test Scores */}
                {currentStep === 3 && (
                    <div ref={testScoresRef}>
                        <div className="mb-6">
                            <h3 className="text-2xl font-semibold text-indigo-700">🎯 Test Scores</h3>
                            <p className="text-gray-500 text-sm mt-1">Enter English proficiency exam scores</p>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            {/* Exam Type */}
                            <div className="col-span-3 md:col-span-1">
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    English Exam Type
                                </label>
                                <select
                                    name="exam_type"
                                    value={formData.exam_type}
                                    onChange={handleChange}
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                >
                                    <option value="">Select exam</option>
                                    <option>IELTS</option>
                                    <option>TOEFL</option>
                                    <option>PTE</option>
                                    <option>Duolingo</option>
                                </select>
                            </div>

                            {/* Exam Date */}
                            <div className="col-span-3 md:col-span-2">
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Exam Date
                                </label>
                                <input
                                    type="date"
                                    name="exam_date"
                                    value={formData.exam_date}
                                    onChange={handleChange}
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                />
                            </div>

                            {/* Listening Score */}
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
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                />
                            </div>

                            {/* Reading Score */}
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
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                />
                            </div>

                            {/* Writing Score */}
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
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                />
                            </div>

                            {/* Speaking Score */}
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
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                />
                            </div>

                            {/* Overall Score */}
                            <div className="col-span-3 md:col-span-2">
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Overall Score
                                </label>
                                <input
                                    type="text"
                                    name="overall_score"
                                    placeholder="0.0"
                                    value={formData.overall_score}
                                    onChange={handleChange}
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                />
                            </div>
                        </div>
                    </div>
                )}

                {/* Step 4: Background */}
                {currentStep === 4 && (
                    <div ref={backgroundRef}>
                        <div className="mb-6">
                            <h3 className="text-2xl font-semibold text-indigo-700">📝 Background Information</h3>
                            <p className="text-gray-500 text-sm mt-1">Provide additional background details</p>
                        </div>
                        <div className="space-y-6">
                            {/* Visa Refusal */}
                            <div>
                                <label className="block font-medium text-gray-700 mb-2">
                                    Visa Refusal History?
                                </label>
                                <select
                                    name="visa_refusal"
                                    value={formData.visa_refusal}
                                    onChange={handleChange}
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                >
                                    <option value="">Select</option>
                                    <option value="YES">Yes</option>
                                    <option value="NO">No</option>
                                </select>
                            </div>

                            {/* Study Permit */}
                            <div>
                                <label className="block font-medium text-gray-700 mb-2">
                                    Valid Study Permit?
                                </label>
                                <select
                                    name="study_permit"
                                    value={formData.study_permit}
                                    onChange={handleChange}
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                >
                                    <option value="">Select</option>
                                    <option value="YES">Yes</option>
                                    <option value="NO">No</option>
                                </select>
                            </div>

                            {/* Additional Details */}
                            <div>
                                <label className="block font-medium text-gray-700 mb-2">
                                    Additional Details
                                </label>
                                <textarea
                                    name="background_details"
                                    rows="4"
                                    placeholder="Any additional information about the student's background..."
                                    value={formData.background_details}
                                    onChange={handleChange}
                                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                                ></textarea>
                            </div>
                        </div>
                    </div>
                )}

                {/* Navigation Buttons */}
                <div className="flex justify-between mt-8 pt-6 border-t">
                    <button
                        onClick={handlePrevious}
                        disabled={currentStep === 1}
                        className={`px-6 py-3 rounded-lg font-medium transition-all ${currentStep === 1
                            ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                            : 'bg-gray-300 text-gray-700 hover:bg-gray-400'
                            }`}
                    >
                        Previous
                    </button>

                    <div className="flex gap-3">
                        <button
                            onClick={handleSaveStep}
                            className="px-6 py-3 border-2 border-indigo-600 text-indigo-600 hover:bg-indigo-50 rounded-lg font-medium transition-all flex items-center gap-2"
                        >
                            <Save size={18} />
                            Save Progress
                        </button>

                        {currentStep < 4 ? (
                            <button
                                onClick={handleNext}
                                className="px-6 py-3 bg-indigo-600 text-white hover:bg-indigo-700 rounded-lg font-medium transition-all flex items-center gap-2 shadow-lg"
                            >
                                Save & Next
                                <ArrowRight size={18} />
                            </button>
                        ) : (
                            <button
                                onClick={handleFinalSubmit}
                                className="px-6 py-3 bg-green-600 text-white hover:bg-green-700 rounded-lg font-medium transition-all flex items-center gap-2 shadow-lg"
                            >
                                <Check size={18} />
                                Create Student
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CreateStudent;
