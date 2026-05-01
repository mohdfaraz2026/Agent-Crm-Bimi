import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { ArrowLeft, Save, ArrowRight, Check, Loader2, Search, User, Building, Mail, ChevronRight, Users, X } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import SearchableSelect from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/toast';
import studentService from '../../services/studentService';
import agentService from '../../services/agentService';
import StudentDocumentUpload from '../../components/students/StudentDocumentUpload';
import { ROLES, REQUIRED_STUDENT_DOCUMENTS } from '../../utils/constants';
import { agentStaffService } from '../../services/agentStaffService';

import useCountries from '../../hooks/useCountries';
import {
  validateRequired,
  validateEmail,
  validateMobile,
  validateDate,
  validateNumber
} from '../../utils/validation';
import { NEED_STU_CREATE_VALIDATION } from '../../utils/validation/student/studentValidation';

const StudentForAgentForm = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const { user } = useSelector((state) => state.auth);
  
  const selectedAgentFromState = location.state?.selectedAgent;
  const isEditMode = false;
  const isAgentMode = true;

  // Agents for Selection (Admin Mode)
  const [agentsList, setAgentsList] = useState([]);
  const [loadingAgents, setLoadingAgents] = useState(false);
  const [staffList, setStaffList] = useState([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  
  // Logic for Relaxed Validation (Admin/Superadmin/Counsellor only need First Name & Email)
  const normalizedRole = user?.role?.toString().toUpperCase();
  const isAdminRoleForRelaxation = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COUNSELLOR].includes(normalizedRole);
  const isRelaxed = !NEED_STU_CREATE_VALIDATION && isAdminRoleForRelaxation;
  
  const isFastTrackRole = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.AGENT].includes(user?.role);

  const isFieldRequired = (fieldName) => {
    // User requested to remove all required validations for this specific form
    return false;
  };

  // Use custom hook for countries and phone codes
  const { countries: countriesData, phoneCodes: phoneCode, loading: countriesLoading } = useCountries();

  const [currentStep, setCurrentStep] = useState(1);
  const [errors, setErrors] = useState({});
  const [studentId, setStudentId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [studentDataForDocs, setStudentDataForDocs] = useState(null);

  // State for manual document upload (before student creation)
  const [pendingDocs, setPendingDocs] = useState([]);
  const [sendNotification, setSendNotification] = useState(true);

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
    c_code: '',
    father: '',
    mother: '',
    dob: '',
    first_language: '',
    nationality: '',
    passport_number: '',
    passport_expiry: '',
    marital_status: '',
    gender: '',
    home_address: '',
    city: '',
    state: '',
    country: '',
    zipcode: '',
    home_contact_number: '',
    referredBy: '',
    agentId: '',
    staffId: '',
    selectedAgentName: '',
    selectedStaffName: '',
    // Education
    education_country: '',
    highest_level: '',
    grading_scheme: '',
    grade_average: '',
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
    background_details: '',
    qualifications: [
      { qualification: '10th', board: '', year: '', physics: '', chemistry: '', biology: '', score: '', percentile: '' },
      { qualification: '12th', board: '', year: '', physics: '', chemistry: '', biology: '', score: '', percentile: '' },
    ],
    // NEET Dedicated Fields
    neet_year: '',
    neet_marks: '',
    neet_rank: '',
    // Transfer Student Fields
    transfer_program: '',
    transfer_year: '',
    transfer_grade: '',
    transfer_country: '',
  });

  // Fetch data
  useEffect(() => {
    const initData = async () => {
      try {
        if (selectedAgentFromState) {
          setFormData(prev => ({
            ...prev,
            referredBy: selectedAgentFromState.uniqueId,
            agentId: selectedAgentFromState.id,
            selectedAgentName: selectedAgentFromState.name
          }));
        } else if (user) {
          setFormData(prev => ({
            ...prev,
            referredBy: user.id || user._id || user.email || 'SELF'
          }));
        }

        // Fetch agents for Admin/SuperAdmin/Counsellor
        if (isAdminRoleForRelaxation) {
          setLoadingAgents(true);
          try {
            const resp = await agentService.getAgents({ limit: 3000, status: 'approved' });
            const formatted = (resp.data || []).map(a => ({
              label: `${a.firstName} ${a.lastName} (${a.companyName || 'N/A'}) - ${a.uniqueId}`,
              value: a._id || a.id,
              uniqueId: a.uniqueId,
              name: `${a.firstName} ${a.lastName}`
            }));
            setAgentsList(formatted);
          } catch (err) {
            console.error('Failed to fetch agents', err);
          } finally {
            setLoadingAgents(false);
          }
        }
      } catch (err) {
        console.error('Error initializing form:', err);
        toast.error('Failed to load initial data');
      }
    };

    initData();
  }, [user]);

  const handleAgentSelection = (agentId) => {
    const agent = agentsList.find(a => a.value === agentId);
    if (agent) {
      setFormData(prev => ({
        ...prev,
        agentId: agent.value,
        referredBy: agent.uniqueId,
        selectedAgentName: agent.name,
        staffId: '', // Clear staff when agent changes
        selectedStaffName: ''
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        agentId: '',
        referredBy: user?.id || user?._id || user?.email || 'SELF',
        selectedAgentName: ''
      }));
    }
  };


  const validateField = (name, value) => {
    let error = '';

    switch (name) {
      case 'firstName':
        error = isFieldRequired('firstName') ? validateRequired(value, 'First name') : '';
        break;
      case 'lastName':
        error = isFieldRequired('lastName') ? validateRequired(value, 'Last name') : '';
        break;
      case 'email':
        error = value ? validateEmail(value) : '';
        break;
      case 'mobile':
        error = value ? validateMobile(value) : '';
        break;
      case 'city':
        error = isFieldRequired('city') ? validateRequired(value, 'City') : '';
        break;
      case 'state':
        error = isFieldRequired('state') ? validateRequired(value, 'State/Province') : '';
        break;
      case 'country':
        error = isFieldRequired('country') ? validateRequired(value, 'Country') : '';
        break;
      case 'zipcode':
        error = isFieldRequired('zipcode') ? validateRequired(value, 'Postal/Zip code') : '';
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
      case 'education_country':
        error = isFieldRequired('education_country') ? validateRequired(value, 'Education country') : '';
        break;
      case 'highest_level':
        error = isFieldRequired('highest_level') ? validateRequired(value, 'Highest level') : '';
        break;
      case 'grading_scheme':
        error = isFieldRequired('grading_scheme') ? validateRequired(value, 'Grading scheme') : '';
        break;
      case 'grade_average':
        error = isFieldRequired('grade_average') ? validateRequired(value, 'Grade average/score') : '';
        break;
      case 'visa_refusal':
        error = isFieldRequired('visa_refusal') ? validateRequired(value, 'Visa refusal status') : '';
        break;
      // Step 3: Test Scores Validation
      case 'exam_type':
        error = isFieldRequired('exam_type') ? validateRequired(value, 'Exam type') : '';
        break;
      case 'exam_date':
        if (!value) {
          error = isFieldRequired('exam_date') ? 'Exam date is required' : '';
        } else {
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
        if (!error && value && !/^\d+(\.\d{1,1})?$/.test(value)) {
          error = 'Invalid format (e.g. 7.5)';
        }
        break;
      // Optional fields that might need validation if provided
      case 'passport_number':
        error = '';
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

    setFormData({ ...formData, [name]: value });

    // Live Validation
    const error = validateField(name, value);
    setErrors(prev => ({
      ...prev,
      [name]: error
    }));
  };

  const handleQualificationChange = (index, field, value) => {
    // Validation Logic
    if (field === 'board') {
      if (value !== "" && !/^[a-zA-Z\s.]*$/.test(value)) return;
    }
    if (field === 'year') {
      if (value !== "" && (!/^\d*$/.test(value) || value.length > 4)) return;
      if (value.length >= 1 && value[0] !== '2') return;
      if (value.length >= 2 && value[1] !== '0') return;
    }
    if (['physics', 'chemistry', 'biology', 'percentile'].includes(field)) {
      if (value !== "" && !/^\d*\.?\d*$/.test(value)) return;
    }
    if (field === 'score') {
        if (value !== "" && !/^[\d/]*\.?[\d/]*$/.test(value)) return;
    }

    const updatedQuals = [...formData.qualifications];
    updatedQuals[index][field] = value;
    setFormData({ ...formData, qualifications: updatedQuals });
  };

  useEffect(() => {
    const fetchStaff = async () => {
      try {
        setLoadingStaff(true);
        const response = await agentStaffService.getStaffForAdmin({ agentId: formData.agentId });
        if (response.success) {
          setStaffList(response.data || []);
        }
      } catch (err) {
        console.error('Error fetching staff list:', err);
      } finally {
        setLoadingStaff(false);
      }
    };

    if (isAdminRoleForRelaxation) {
      fetchStaff();
    }
  }, [formData.agentId, isAdminRoleForRelaxation]);

  const validateStep = (step) => {
    const newErrors = {};
    const stepFields = isRelaxed
      ? {
        1: ['firstName', 'email'],
        2: [],
        3: [],
        4: []
      }
      : isFastTrackRole
        ? {
          1: ['firstName', 'lastName', 'email', 'mobile', 'city', 'state', 'country', 'zipcode'],
          2: [],
          3: [],
          4: []
        }
        : {
          1: ['firstName', 'lastName', 'email', 'mobile', 'dob'],
          2: ['education_country', 'highest_level', 'grading_scheme', 'grade_average'],
          3: ['exam_type', 'exam_date', 'listening_score', 'reading_score', 'writing_score', 'speaking_score', 'overall_score', 'visa_refusal'],
          4: []
        };

    const fieldsToCheck = stepFields[step] || [];

    fieldsToCheck.forEach(field => {
      const error = validateField(field, formData[field]);
      if (error) {
        newErrors[field] = error;
      }
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSaveStep = async () => {
    // In edit mode, we can optionally save current step, 
    // but for now let's just toast success as placeholder for progress
    toast.success(`Step ${currentStep} progress saved!`);
  };

  const handleNext = async () => {
    if (validateStep(currentStep)) {
      if (currentStep < 4) {
        setCurrentStep(currentStep + 1);
        window.scrollTo(0, 0);
      }
    } else {
      toast.error('Please fix the errors before proceeding');
    }
  };

  const handlePrevious = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleFinalSubmit = async (shouldNavigate = true) => {
    if (!shouldNavigate && !validateStep(currentStep)) {
      toast.error('Please fix the errors before proceeding');
      return;
    }

    // Create mode: move from Step 3 Background to Step 4 Documents without API call
    if (!isEditMode && !shouldNavigate) {
      if (validateStep(3)) {
        setCurrentStep(4);
        window.scrollTo(0, 0);
        return;
      } else {
        toast.error('Please fix the errors before proceeding');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      // Map frontend fields to backend expected fields
      const submissionData = {
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email,
        phone: formData.mobile,
        countryCode: formData.c_code,
        fatherName: formData.father,
        motherName: formData.mother,
        // Send null for empty dates to avoid Mongoose CastError
        dateOfBirth: formData.dob || null,
        nationality: formData.nationality,
        passportNumber: formData.passport_number,
        passportExpiry: formData.passport_expiry || null,
        maritalStatus: formData.marital_status || 'Single',
        gender: formData.gender || null, // Send null if empty to avoid enum validation error
        address: formData.home_address,
        city: formData.city,
        state: formData.state,
        country: formData.country,
        postalCode: formData.zipcode,
        homeContactNumber: formData.home_contact_number,
        referredBy: formData.referredBy,
        agentId: formData.agentId,
        staffId: formData.staffId,
        // Education
        educationCountry: formData.education_country,
        highestLevel: formData.highest_level,
        gradingScheme: formData.grading_scheme,
        gradeAverage: formData.grade_average,
        // Test Scores
        examType: formData.exam_type,
        examDate: formData.exam_date || null,
        listeningScore: formData.listening_score,
        readingScore: formData.reading_score,
        writingScore: formData.writing_score,
        speakingScore: formData.speaking_score,
        overallScore: formData.overall_score,
        // Backend expects qualifications
        qualifications: formData.qualifications,
        // NEET
        neetYear: formData.neet_year,
        neetMarks: formData.neet_marks,
        neetRank: formData.neet_rank,
        // Transfer
        transferProgram: formData.transfer_program,
        transferYear: formData.transfer_year,
        transferGrade: formData.transfer_grade,
        transferCountry: formData.transfer_country,
        sendNotification,
        // Background
        visaRefusal: formData.visa_refusal,
        backgroundDetails: formData.background_details,
      };

      let response;
      let newStudentId = studentId;

      if (isEditMode) {
        response = await studentService.updateStudent(id, submissionData);
      } else {
        // Create student for agent using dedicated endpoint
        response = await studentService.createStudentForAgent(submissionData);
        newStudentId = response?.data?.student?._id || response?.data?.student?.id || response?.data?._id || response?.data?.id;

        // Upload pending documents if any
        if (newStudentId && pendingDocs.length > 0) {
          for (const doc of pendingDocs) {
            try {
              const docFormData = new FormData();
              docFormData.append('documentName', doc.key || doc.label);
              docFormData.append('file', doc.file);
              await studentService.uploadDocument(newStudentId, docFormData);
            } catch (docErr) {
              console.error(`Failed to upload ${doc.label}:`, docErr);
              // We continue uploading other docs even if one fails
            }
          }
        }
      }

      toast.success(`Student ${isEditMode ? 'updated' : 'created'} successfully!`);
      setTimeout(() => {
        navigate('/students');
      }, 1500);

    } catch (err) {
      console.error('Submission error:', err);
      toast.error(err.response?.data?.message || `Failed to ${isEditMode ? 'update' : 'create'} student`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Removed static countriesData and phoneCode arrays as they are now state variables

  const steps = [
    { number: 1, title: 'Personal Info', ref: generalRef },
    { number: 2, title: 'Education', ref: educationRef },
    { number: 3, title: 'Test & Background', ref: testScoresRef },
    { number: 4, title: 'Documents', ref: null },
  ];

  if (countriesLoading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 bg-gradient-to-br from-gray-50 to-gray-100 min-h-screen">
      {/* Header */}
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Students', link: '/students' },
          { label: 'Student for Agent' }
        ]}
      />

      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">
          Register Student for Agent
        </h1>
        <p className="text-gray-600 text-sm mt-1 font-medium italic">Step {currentStep} of 4 - {steps[currentStep - 1].title}</p>
      </div>

      {/* Progress Steps */}
      <div className="bg-white rounded-2xl shadow-lg p-4 md:p-6 mb-6 overflow-x-auto">
        <div className="flex items-center justify-between min-w-[300px] md:min-w-0">
          {steps.map((step, index) => (
            <React.Fragment key={step.number}>
              <div className="flex flex-col items-center min-w-[80px]">
                <div className={`w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center font-semibold transition-all ${currentStep > step.number
                  ? 'bg-green-500 text-white'
                  : currentStep === step.number
                    ? 'bg-indigo-600 text-white ring-2 md:ring-4 ring-indigo-200'
                    : 'bg-gray-200 text-gray-500'
                  }`}>
                  {currentStep > step.number ? <Check size={16} /> : step.number}
                </div>
                <span className={`text-xs md:text-sm mt-2 font-medium text-center ${currentStep === step.number ? 'text-indigo-600' : 'text-gray-500'
                  }`}>
                  {step.title}
                </span>
              </div>
              {index < steps.length - 1 && (
                <div className={`hidden md:block flex-1 h-1 mx-2 md:mx-4 rounded transition-all ${currentStep > step.number ? 'bg-green-500' : 'bg-gray-200'
                  }`} />
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Form Content */}
      <div className="bg-white rounded-2xl shadow-lg p-4 md:p-8">
        {/* Step 1: Personal Information */}
        {currentStep === 1 && (
          <div ref={generalRef}>
            <div className="mb-6">
              <h3 className="text-2xl font-semibold text-indigo-700">👤 Personal Information</h3>
              <p className="text-gray-500 text-sm mt-1">Fill in the student's personal and passport details</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Referral Agent Selection (Always required for this form) */}
              {isAdminRoleForRelaxation && (
                <>
                  <div className="col-span-1">
                    <label className="block text-sm font-bold text-indigo-700 mb-2">Select Referral Agent</label>
                    <SearchableSelect
                      options={agentsList}
                      value={formData.agentId}
                      onChange={handleAgentSelection}
                      placeholder={loadingAgents ? "Loading agents..." : "Search and select agent..."}
                      searchPlaceholder="Type name or ID to search..."
                      disabled={loadingAgents}
                    />
                    <p className="text-[10px] text-gray-500 mt-1.5 flex items-center gap-1 italic">
                      <Check size={10} className="text-green-500" /> 
                      The student will be registered under this agent.
                    </p>
                  </div>

                  {/* Staff Member Selection */}
                  <div className="col-span-1">
                    <label className="block text-sm font-bold text-indigo-700 mb-2 uppercase tracking-wide flex items-center gap-2">
                       Agent's Team Member
                    </label>
                    <SearchableSelect
                      options={staffList.map(staff => ({
                        value: staff._id,
                        label: `${staff.firstName} ${staff.lastName} (${staff.uniqueId})`,
                        agent: staff.agent_id // For potential verification
                      }))}
                      value={formData.staffId}
                      onChange={(val, label) => {
                        const selectedStaff = staffList.find(s => s._id === val);
                        const update = { staffId: val, selectedStaffName: label };
                        
                        // If we selected a staff member and no agent is selected, 
                        // automatically select their parent agent
                        if (selectedStaff && !formData.agentId) {
                          const parentAgent = selectedStaff.agent_id;
                          if (parentAgent) {
                            update.agentId = parentAgent._id || parentAgent;
                            update.selectedAgentName = parentAgent.companyName || parentAgent.fullName || 'Parent Agent';
                          }
                        }
                        
                        setFormData({ ...formData, ...update });
                      }}
                      loading={loadingStaff}
                      placeholder={formData.agentId ? "Search team member..." : "Search team member (all agents)..."}
                    />
                    {!formData.staffId ? (
                      formData.agentId ? (
                        <p className="text-[10px] text-gray-500 mt-1.5 flex items-center gap-1 italic">
                          <Check size={10} className="text-green-500" /> 
                          Registering under parent agent: <strong>{formData.selectedAgentName}</strong>
                        </p>
                      ) : (
                        <p className="text-[10px] text-amber-600 mt-1.5 italic flex items-center gap-1 font-medium leading-tight">
                          <Check size={10} /> Showing team from all agents. Select to attribute to staff.
                        </p>
                      )
                    ) : (
                      <p className="text-[10px] text-indigo-600 mt-1.5 flex items-center gap-1 font-bold italic transition-all animate-pulse">
                        <Check size={10} className="text-indigo-600" /> 
                        Priority Active: Registering under member <strong>{formData.selectedStaffName}</strong>
                      </p>
                    )}
                  </div>
                </>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">First Name {isFieldRequired('firstName') && <span className="text-red-500">*</span>}</label>
                <input
                  type="text"
                  name="firstName"
                  placeholder="Enter first name"
                  value={formData.firstName}
                  onChange={handleChange}
                  className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.firstName ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                />
                {errors.firstName && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.firstName}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Last Name {isFieldRequired('lastName') && <span className="text-red-500">*</span>}</label>
                <input
                  type="text"
                  name="lastName"
                  placeholder="Enter last name"
                  value={formData.lastName}
                  onChange={handleChange}
                  className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.lastName ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                />
                {errors.lastName && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.lastName}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Email Address {isFieldRequired('email') && <span className="text-red-500">*</span>}</label>
                <input
                  type="email"
                  name="email"
                  placeholder="student@example.com"
                  value={formData.email}
                  onChange={handleChange}
                  className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.email ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                />
                {errors.email && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.email}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Mobile Number {isFieldRequired('mobile') && <span className="text-red-500">*</span>}</label>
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
                  <input
                    type="text"
                    name="mobile"
                    placeholder="Enter mobile number"
                    value={formData.mobile}
                    onChange={handleChange}
                    className={`border rounded-lg p-3 w-full focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.mobile ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                  />
                </div>
                {errors.mobile && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.mobile}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Father's Name</label>
                <input
                  type="text"
                  name="father"
                  placeholder="Enter father's name"
                  value={formData.father}
                  onChange={handleChange}
                  className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Mother's Name</label>
                <input
                  type="text"
                  name="mother"
                  placeholder="Enter mother's name"
                  value={formData.mother}
                  onChange={handleChange}
                  className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Date of Birth</label>
                <input
                  type="date"
                  name="dob"
                  value={formData.dob}
                  onChange={handleChange}
                  className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.dob ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                />
                {errors.dob && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.dob}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">First Language</label>
                <input
                  type="text"
                  name="first_language"
                  placeholder="e.g., English, Hindi"
                  value={formData.first_language}
                  onChange={handleChange}
                  className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Country of Citizenship</label>
                <SearchableSelect
                  options={countriesData.map(c => ({ label: c.name, value: c.name }))}
                  value={formData.nationality}
                  onChange={(val) => handleChange({ target: { name: 'nationality', value: val } })}
                  placeholder="Select country"
                />
              </div>


              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Passport Number</label>
                <input
                  type="text"
                  name="passport_number"
                  placeholder="Enter passport number"
                  value={formData.passport_number}
                  onChange={handleChange}
                  className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Passport Expiry Date</label>
                <input
                  type="date"
                  name="passport_expiry"
                  value={formData.passport_expiry}
                  onChange={handleChange}
                  className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.passport_expiry ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                />
                {errors.passport_expiry && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.passport_expiry}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Marital Status</label>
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
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Gender</label>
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

            <div className="mt-8 pt-8 border-t border-gray-100">
              <h3 className="text-xl font-semibold text-indigo-700 mb-4">📍 Address Details</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="col-span-1 md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Home Address</label>
                  <input
                    type="text"
                    name="home_address"
                    placeholder="Enter complete address"
                    value={formData.home_address}
                    onChange={handleChange}
                    className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">City {isFieldRequired('city') && <span className="text-red-500">*</span>}</label>
                  <input
                    type="text"
                    name="city"
                    placeholder="Enter city"
                    value={formData.city}
                    onChange={handleChange}
                    className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.city ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                  />
                  {errors.city && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.city}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">State/Province {isFieldRequired('state') && <span className="text-red-500">*</span>}</label>
                  <input
                    type="text"
                    name="state"
                    placeholder="Enter state"
                    value={formData.state}
                    onChange={handleChange}
                    className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.state ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                  />
                  {errors.state && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.state}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Country {isFieldRequired('country') && <span className="text-red-500">*</span>}</label>
                  <SearchableSelect
                    options={countriesData.map(c => ({ label: c.name, value: c.name }))}
                    value={formData.country}
                    onChange={(val) => handleChange({ target: { name: 'country', value: val } })}
                    placeholder="Select country"
                    className={errors.country ? 'border-red-500 rounded-lg' : ''}
                  />
                  {errors.country && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.country}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Postal/Zip Code {isFieldRequired('zipcode') && <span className="text-red-500">*</span>}</label>
                  <input
                    type="text"
                    name="zipcode"
                    placeholder="Enter postal code"
                    value={formData.zipcode}
                    onChange={handleChange}
                    className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.zipcode ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                  />
                  {errors.zipcode && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.zipcode}</p>}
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
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Country of Education</label>
                <SearchableSelect
                  options={countriesData.map(c => ({ label: c.name, value: c.name }))}
                  value={formData.education_country}
                  onChange={(val) => handleChange({ target: { name: 'education_country', value: val } })}
                  placeholder="Select country"
                  className={errors.education_country ? 'border-red-500 rounded-lg' : ''}
                />
                {errors.education_country && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.education_country}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Grading Scheme</label>
                <select
                  name="grading_scheme"
                  value={formData.grading_scheme}
                  onChange={handleChange}
                  className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.grading_scheme ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                >
                  <option value="">Select scheme</option>
                  <option>Percentage</option>
                  <option>CGPA</option>
                  <option>GPA</option>
                </select>
                {errors.grading_scheme && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.grading_scheme}</p>}
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">Grade Average/Score (Overall)</label>
                <input
                  type="text"
                  name="grade_average"
                  placeholder="e.g., 85% or 8.5 CGPA"
                  value={formData.grade_average}
                  onChange={handleChange}
                  className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.grade_average ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                />
                {errors.grade_average && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.grade_average}</p>}
              </div>
            </div>

            {/* Professional Qualifications Table */}
            <div className="mt-8">
              <h4 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-4 border-l-4 border-indigo-600 pl-3">
                Educational Qualifications
              </h4>
              
              <div className="overflow-hidden border border-gray-300 rounded-lg bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead className="bg-gray-50 border-b border-gray-300">
                      <tr className="text-[11px] font-bold text-gray-600 uppercase tracking-wider">
                        <th className="px-6 py-4 border-r border-gray-300">Qualification</th>
                        <th className="px-6 py-4 min-w-[250px] border-r border-gray-300">Board / University Name</th>
                        <th className="px-4 py-4 text-center border-r border-gray-300">Year Of Passing</th>
                        <th className="px-3 py-4 text-center border-r border-gray-300">Phy Marks</th>
                        <th className="px-3 py-4 text-center border-r border-gray-300">Chem Marks</th>
                        <th className="px-3 py-4 text-center border-r border-gray-300">Bio Marks</th>
                        <th className="px-4 py-4 text-center border-r border-gray-300">%tile</th>
                        <th className="px-6 py-4 min-w-[150px]">Score / Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {formData.qualifications.map((row, index) => (
                        <tr key={index} className="hover:bg-gray-50">
                          <td className="px-6 py-4 font-semibold text-gray-800 bg-gray-50/50 border-r border-gray-300">
                            {row.qualification}
                          </td>
                          <td className="px-4 py-4 border-r border-gray-300">
                            <input
                              type="text"
                              value={row.board}
                              onChange={(e) => handleQualificationChange(index, 'board', e.target.value)}
                              className="w-full bg-white border border-gray-300 focus:border-indigo-500 rounded px-3 py-2 outline-none text-sm transition placeholder:text-gray-400"
                              placeholder="e.g., CBSE"
                            />
                          </td>
                          <td className="px-3 py-4 text-center border-r border-gray-300">
                            <input
                              type="text"
                              value={row.year}
                              onChange={(e) => handleQualificationChange(index, 'year', e.target.value)}
                              className="w-20 mx-auto bg-white border border-gray-300 focus:border-indigo-500 rounded px-2 py-2 text-center outline-none text-sm transition"
                              placeholder="YYYY"
                            />
                          </td>
                          <td className="px-2 py-4 text-center border-r border-gray-300">
                            <input
                              type="text"
                              value={row.physics}
                              onChange={(e) => handleQualificationChange(index, 'physics', e.target.value)}
                              className="w-14 mx-auto bg-white border border-gray-300 focus:border-indigo-500 rounded px-2 py-2 text-center outline-none text-sm transition font-medium"
                              placeholder="0"
                            />
                          </td>
                          <td className="px-2 py-4 text-center border-r border-gray-300">
                            <input
                              type="text"
                              value={row.chemistry}
                              onChange={(e) => handleQualificationChange(index, 'chemistry', e.target.value)}
                              className="w-14 mx-auto bg-white border border-gray-300 focus:border-indigo-500 rounded px-2 py-2 text-center outline-none text-sm transition font-medium"
                              placeholder="0"
                            />
                          </td>
                          <td className="px-2 py-4 text-center border-r border-gray-300">
                            <input
                              type="text"
                              value={row.biology}
                              onChange={(e) => handleQualificationChange(index, 'biology', e.target.value)}
                              className="w-14 mx-auto bg-white border border-gray-300 focus:border-indigo-500 rounded px-2 py-2 text-center outline-none text-sm transition font-medium"
                              placeholder="0"
                            />
                          </td>
                          <td className="px-3 py-4 text-center border-r border-gray-300">
                            <input
                              type="text"
                              value={row.percentile}
                              onChange={(e) => handleQualificationChange(index, 'percentile', e.target.value)}
                              className="w-16 mx-auto bg-white border border-gray-300 focus:border-indigo-500 rounded px-2 py-2 text-center outline-none text-sm transition font-bold text-indigo-600"
                              placeholder="0.0"
                            />
                          </td>
                          <td className="px-4 py-4">
                            <input
                              type="text"
                              value={row.score}
                              onChange={(e) => handleQualificationChange(index, 'score', e.target.value)}
                              className="w-full bg-white border border-gray-300 focus:border-indigo-500 rounded px-3 py-2 outline-none text-sm transition font-black text-gray-700"
                              placeholder="450/600"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* NEET Dedicated Section */}
            <div className="mt-8">
              <h4 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-4 border-l-4 border-orange-500 pl-3">
                NEET Exam Information
              </h4>
              <div className="bg-white border border-gray-300 rounded-lg p-6 shadow-sm mb-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-2">NEET Year of Passing</label>
                    <input
                      type="text"
                      name="neet_year"
                      placeholder="YYYY"
                      value={formData.neet_year || ''}
                      onChange={handleChange}
                      className="w-full bg-white border border-gray-200 focus:border-orange-500 rounded px-3 py-2 outline-none text-sm transition font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-2">Total Marks Obtained</label>
                    <input
                      type="text"
                      name="neet_marks"
                      placeholder=""
                      value={formData.neet_marks || ''}
                      onChange={handleChange}
                      className="w-full bg-white border border-gray-200 focus:border-orange-500 rounded px-3 py-2 outline-none text-sm transition font-black text-orange-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-2">Category Rank</label>
                    <input
                      type="text"
                      name="neet_rank"
                      placeholder="e.g., 12500"
                      value={formData.neet_rank || ''}
                      onChange={handleChange}
                      className="w-full bg-white border border-gray-200 focus:border-orange-500 rounded px-3 py-2 outline-none text-sm transition font-bold"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Transfer Student Dedicated Section */}
            <div className="mt-8">
              <h4 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-4 border-l-4 border-indigo-600 pl-3">
                For Transfer Student (Previous Studies)
              </h4>
              <div className="bg-white border border-gray-300 rounded-lg p-6 shadow-sm mb-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-2">Program Name</label>
                    <input
                      type="text"
                      name="transfer_program"
                      placeholder="e.g. MBBS (Year 1/2)"
                      value={formData.transfer_program || ''}
                      onChange={handleChange}
                      className="w-full bg-white border border-gray-200 focus:border-indigo-500 rounded px-3 py-2 outline-none text-sm transition font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-2">Year / Semester</label>
                    <input
                      type="text"
                      name="transfer_year"
                      placeholder="e.g. 2nd Year / 4th Sem"
                      value={formData.transfer_year || ''}
                      onChange={handleChange}
                      className="w-full bg-white border border-gray-200 focus:border-indigo-500 rounded px-3 py-2 outline-none text-sm transition font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-2">Grade / CGPA</label>
                    <input
                      type="text"
                      name="transfer_grade"
                      placeholder="e.g. 75% or 3.8 GPA"
                      value={formData.transfer_grade || ''}
                      onChange={handleChange}
                      className="w-full bg-white border border-gray-200 focus:border-indigo-500 rounded px-3 py-2 outline-none text-sm transition font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-2">Country</label>
                    <input
                      type="text"
                      name="transfer_country"
                      placeholder="Enter Country"
                      value={formData.transfer_country || ''}
                      onChange={handleChange}
                      className="w-full bg-white border border-gray-200 focus:border-indigo-500 rounded px-3 py-2 outline-none text-sm transition font-bold"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Test Scores */}
        {currentStep === 3 && (
          <div ref={testScoresRef}>
            <h3 className="text-2xl font-semibold text-indigo-700 mb-6">🎯 Test Scores</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">English Exam Type</label>
                <select
                  name="exam_type"
                  value={formData.exam_type}
                  onChange={handleChange}
                  className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.exam_type ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                >
                  <option value="">Select exam</option>
                  <option>IELTS</option>
                  <option>TOEFL</option>
                  <option>PTE</option>
                  <option>Duolingo</option>
                </select>
                {errors.exam_type && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.exam_type}</p>}
              </div>
              <div className="col-span-1 md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">Exam Date</label>
                <input
                  type="date"
                  name="exam_date"
                  value={formData.exam_date}
                  onChange={handleChange}
                  className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.exam_date ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                />
                {errors.exam_date && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.exam_date}</p>}
              </div>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 col-span-1 md:col-span-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Listening</label>
                  <input
                    type="text"
                    name="listening_score"
                    placeholder="0.0"
                    value={formData.listening_score}
                    onChange={handleChange}
                    className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.listening_score ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                  />
                  {errors.listening_score && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.listening_score}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Reading</label>
                  <input
                    type="text"
                    name="reading_score"
                    placeholder="0.0"
                    value={formData.reading_score}
                    onChange={handleChange}
                    className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.reading_score ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                  />
                  {errors.reading_score && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.reading_score}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Writing</label>
                  <input
                    type="text"
                    name="writing_score"
                    placeholder="0.0"
                    value={formData.writing_score}
                    onChange={handleChange}
                    className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.writing_score ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                  />
                  {errors.writing_score && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.writing_score}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Speaking</label>
                  <input
                    type="text"
                    name="speaking_score"
                    placeholder="0.0"
                    value={formData.speaking_score}
                    onChange={handleChange}
                    className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.speaking_score ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                  />
                  {errors.speaking_score && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.speaking_score}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Overall</label>
                  <input
                    type="text"
                    name="overall_score"
                    placeholder="0.0"
                    value={formData.overall_score}
                    onChange={handleChange}
                    className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.overall_score ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                  />
                  {errors.overall_score && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.overall_score}</p>}
                </div>
              </div>
            </div>
            <div ref={backgroundRef}>
            <h3 className="text-2xl font-semibold text-indigo-700 mb-6 mt-[40px]">📝 Background</h3>
            <div className="space-y-6">
              <div>
                <label className="block font-medium text-gray-700 mb-2">Visa Refusal History?</label>
                <select
                  name="visa_refusal"
                  value={formData.visa_refusal}
                  onChange={handleChange}
                  className={`w-full border rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none transition ${errors.visa_refusal ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                >
                  <option value="">Select</option>
                  <option value="YES">Yes</option>
                  <option value="NO">No</option>
                </select>
                {errors.visa_refusal && <p className="text-red-500 text-[10px] mt-1 font-bold italic uppercase">{errors.visa_refusal}</p>}
              </div>
              <div>
                <label className="block font-medium text-gray-700 mb-2">Additional Details</label>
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
          </div>
          
        )}

        {/* Step 4: Document Upload */}
        {currentStep === 4 && (
          <div>
            <div className="mb-6">
              <h3 className="text-2xl font-semibold text-indigo-700">📂 Document Upload</h3>
              <p className="text-gray-500 text-sm mt-1 italic font-medium">
                Upload student documents for verification.
                {(user?.role === ROLES.ADMIN || user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.AGENT || user?.role === ROLES.COUNSELLOR) && (
                  <span className="text-indigo-500 block">Note: This step is optional for your role.</span>
                )}
              </p>
            </div>

            {/* In Edit Mode -> Render with live student data */}
            {isEditMode && studentDataForDocs ? (
              <StudentDocumentUpload
                student={studentDataForDocs}
                isAdmin={user?.role === ROLES.ADMIN || user?.role === ROLES.SUPER_ADMIN}
                isCounsellor={[ROLES.COUNSELLOR, ROLES.COUNSELLOR_STAFF].includes(user?.role)}
                onUploadSuccess={async () => {
                  const fresh = await studentService.getStudentById(studentId);
                  setStudentDataForDocs(fresh?.data?.student || fresh?.data);
                }}
              />
            ) : !isEditMode ? (
              /* In Create Mode -> Render with pendingDocs state (Client Side) */
              <StudentDocumentUpload
                student={null} // No student yet
                isManualMode={true}
                pendingDocs={pendingDocs}
                setPendingDocs={setPendingDocs}
                isAdmin={user?.role === ROLES.ADMIN || user?.role === ROLES.SUPER_ADMIN}
                isCounsellor={[ROLES.COUNSELLOR, ROLES.COUNSELLOR_STAFF].includes(user?.role)}
              />
            ) : (
              <div className="p-12 text-center bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
                <Loader2 className="w-12 h-12 text-indigo-600 animate-spin mx-auto mb-4" />
                <p className="text-gray-600 font-bold uppercase text-xs tracking-widest">Initializing upload system...</p>
              </div>
            )}

            {/* Notification Switch */}
            <div className="mt-8 p-6 bg-indigo-50 rounded-2xl border border-indigo-100 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-white rounded-xl shadow-sm flex items-center justify-center text-indigo-600">
                   <Mail size={24} />
                </div>
                <div>
                  <h4 className="text-lg font-bold text-gray-900 leading-tight">Registration Notifications</h4>
                  <p className="text-sm text-gray-600 mt-1">Send welcome email to student and registration alert to agent</p>
                </div>
              </div>
              
              <label className="relative inline-flex items-center cursor-pointer group">
                <input 
                  type="checkbox" 
                  className="sr-only peer"
                  checked={sendNotification}
                  onChange={(e) => setSendNotification(e.target.checked)}
                />
                <div className="w-14 h-7 bg-gray-300 peer-focus:outline-none ring-0 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-indigo-600 shadow-inner group-hover:after:scale-110 transition-all"></div>
                <span className="ml-3 text-sm font-bold text-indigo-900 min-w-[60px] uppercase tracking-wider">
                  {sendNotification ? 'Enabled' : 'Disabled'}
                </span>
              </label>
            </div>

            <div className="mt-8 pt-8 border-t flex justify-between">
              {/* Previous Button for Documents Step */}
              <button
                onClick={handlePrevious}
                className="px-6 py-3 bg-gray-300 text-gray-700 hover:bg-gray-400 rounded-lg font-medium transition-all"
              >
                Previous
              </button>

              <button
                onClick={() => handleFinalSubmit(true)}
                disabled={isSubmitting}
                className="px-10 py-4 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200 hover:scale-[1.02] active:scale-95 flex items-center gap-2"
              >
                {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                {isEditMode ? 'Update & Exit' : 'Create & Exit'}
              </button>
            </div>
          </div>
        )}

        {/* Navigation for Steps 1-3 */}
        {currentStep < 4 && (
          <div className="flex flex-col-reverse md:flex-row justify-between gap-4 mt-8 pt-6 border-t">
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
            <div className="flex flex-col md:flex-row gap-3 w-full md:w-auto">
              {/* Removed Save Progress Button */}
              {currentStep < 4 ? (
                <button
                  onClick={currentStep === 3 ? () => handleFinalSubmit(false) : handleNext}
                  className="px-6 py-3 bg-indigo-600 text-white hover:bg-indigo-700 rounded-lg font-medium transition-all flex items-center gap-2 shadow-lg cursor-pointer"
                >
                  {currentStep === 3 ? (isSubmitting ? 'Saving...' : 'Next') : 'Save & Next'}
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight size={18} />}
                </button>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default StudentForAgentForm;
