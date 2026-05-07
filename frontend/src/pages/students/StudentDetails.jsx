import React, { useState, useRef, useEffect } from "react";
import { useParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { User, UserCircle2, Home, GraduationCap, MessageSquare, Lock, Edit, ChevronLeft, Globe, MapPin, Phone, Mail, Calendar, FileText, CheckCircle2, LogOut, KeyRound } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { logout } from '../../store/slices/authSlice';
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
import studentService from '../../services/studentService';
import agentService from '../../services/agentService';
import { applicationService } from '../../services/applicationService';
import { documentService } from '../../services/documentService';
import apiClient from '../../services/apiClient';
import { REQUIRED_STUDENT_DOCUMENTS, ROLES } from '../../utils/constants';
import StudentDocumentUpload from '../../components/students/StudentDocumentUpload';
import IssueAdmissionModal from '../../components/students/IssueAdmissionModal';
import ProgramDetailsModal from '../../components/students/ProgramDetailsModal';
import PageHeader from '../../components/layout/PageHeader';
import { AlertCircle, Shield, ExternalLink, Download, Trash2, Loader2, Save, PlusCircle, Clock, CheckCircle2 as CheckCircle, Users } from 'lucide-react';
import { FiDollarSign } from 'react-icons/fi';
import { useToast } from '../../components/ui/toast';
import { validateStudentEdit } from '../../utils/validation/student/studentValidation';


const EditableField = ({ label, value, isEditing, onChange, type = "text", options = [], icon: Icon, forceReadOnly = false, validationType = "none", max }) => {
  const getInputValue = () => {
    if (type === 'date' && value) {
      if (typeof value === 'string') {
        if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
        if (value.includes('T')) return value.split('T')[0];

        const parsedFromString = new Date(value);
        if (!Number.isNaN(parsedFromString.getTime())) {
          return parsedFromString.toISOString().split('T')[0];
        }
        return "";
      }
      try {
        return new Date(value).toISOString().split('T')[0];
      } catch (e) {
        return "";
      }
    }
    return value || "";
  };

  const effectivelyEditing = isEditing && !forceReadOnly;

  const handleInputChange = (e) => {
    let newVal = e.target.value;
    
    if (validationType === "alpha") {
      newVal = newVal.replace(/[^a-zA-Z\s]/g, "");
    } else if (validationType === "number") {
      newVal = newVal.replace(/[^0-9]/g, "");
    } else if (validationType === "decimal") {
      newVal = newVal.replace(/[^0-9.]/g, "");
      const parts = newVal.split('.');
      if (parts.length > 2) newVal = parts[0] + '.' + parts.slice(1).join('');
    }
    
    onChange(newVal);
  };

  return (
    <div>
      <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2 whitespace-nowrap">
        {Icon ? <Icon className="inline w-3 h-3 mr-1" /> : null}
        {label}
      </label>
      {effectivelyEditing ? (
        type === "select" ? (
          <select
            className="w-full bg-white border border-blue-300 rounded-xl px-4 py-3 text-gray-900 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all h-[46px]"
            value={value || ""}
            onChange={handleInputChange}
          >
            <option value="">Select {label}</option>
            {options.map(opt => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        ) : (
          <input
            type={type}
            className="w-full bg-white border border-blue-300 rounded-xl px-4 py-3 text-gray-900 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all h-[46px]"
            value={getInputValue()}
            onChange={handleInputChange}
            max={max}
            placeholder={`Enter ${label}...`}
          />
        )
      ) : (
        <div className={`bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 font-medium min-h-[46px] flex items-center ${forceReadOnly && isEditing ? 'opacity-70 bg-gray-100 cursor-not-allowed' : ''}`}>
          {type === 'date' && value ? new Date(value).toLocaleDateString() : (value || "-")}
        </div>
      )}
    </div>
  );
};

const PhoneField = ({ label, countryCodeName, phoneName, data, isEditing, onChange, countries = [], icon: Icon }) => {
  const countryCodeValue = data?.[countryCodeName] || '91';
  const phoneValue = data?.[phoneName] || '';

  if (!isEditing) {
    return (
      <EditableField
        label={label}
        value={phoneValue ? `+${countryCodeValue} ${phoneValue}` : ''}
        isEditing={false}
        onChange={() => { }}
        icon={Icon}
      />
    );
  }

  return (
    <div className="space-y-1">
      <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2 whitespace-nowrap">
        {Icon ? <Icon className="inline w-3 h-3 mr-1" /> : null}
        {label}
      </label>
      <div className="flex gap-2">
        <select
          value={countryCodeValue}
          onChange={(e) => onChange(countryCodeName, e.target.value)}
          className="w-24 bg-white border border-blue-300 rounded-xl px-2 py-3 text-sm font-medium text-gray-900 outline-none focus:ring-2 focus:ring-blue-500 h-[46px]"
        >
          {countries.map((country, i) => (
            <option key={`${country.code}-${i}`} value={country.phone[0]}>
              {country.code} (+{country.phone[0]})
            </option>
          ))}
          {countries.length === 0 && <option value="91">IN (+91)</option>}
        </select>
        <input
          type="tel"
          value={phoneValue}
          onChange={(e) => onChange(phoneName, e.target.value.replace(/\D/g, '').slice(0, 15))}
          className="flex-1 bg-white border border-blue-300 rounded-xl px-4 py-3 text-sm font-medium text-gray-900 outline-none focus:ring-2 focus:ring-blue-500 h-[46px]"
          placeholder="Number"
        />
      </div>
    </div>
  );
};

const StudentDetails = ({ studentId: explicitId, forceReadOnly = false }) => {
  const { id: paramId } = useParams();
  const id = explicitId || paramId;
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("general");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const generalRef = useRef(null);
  const educationRef = useRef(null);
  const testScoresRef = useRef(null);
  const backgroundRef = useRef(null);
  const uploadRef = useRef(null);
  const profileRef = useRef(null);
  const applicationsRef = useRef(null);
  const [selectedApp, setSelectedApp] = useState(null);
  const [missingDocs, setMissingDocs] = useState([]);
  const { user } = useSelector((state) => state.auth);
  const dispatch = useDispatch();
  const [studentData, setStudentData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    mobile: "",
    c_code: "91",
    father: "",
    mother: "",
    dob: "",
    first_language: "",
    nationality: "",
    passport_number: "",
    passport_expiry: "",
    marital_status: "Single",
    gender: "Male",
    home_address: "",
    city: "",
    state: "",
    country: "",
    zipcode: "",
    home_contact_number: "",
    // Education
    academicLevel: "",
    educationCountry: "",
    highestLevel: "",
    gradingScheme: "",
    gradeAverage: "",
    // NEET & Transfer
    neet_year: "",
    neet_marks: "",
    neet_rank: "",
    transfer_program: "",
    transfer_year: "",
    transfer_grade: "",
    transfer_country: "",
    qualifications: [
      { qualification: '10th', board: '', year: '', physics: '', chemistry: '', biology: '', score: '', percentile: '' },
      { qualification: '12th', board: '', year: '', physics: '', chemistry: '', biology: '', score: '', percentile: '' },
    ],
    // Test Scores
    examType: "",
    examDate: "",
    listeningScore: "",
    readingScore: "",
    writingScore: "",
    speakingScore: "",
    overallScore: "",
    // Background
    visaRefusal: "",
    studyPermit: "",
    backgroundDetails: "",
    // System fields
    studentId: "",
    referredBy: "",
    referrerUniqueId: "",
    referrerObjectId: null,
    addedBy: null,
    agentId: null,
    counsellorId: null,
    isDeleted: false,
    status: "",
    // Extra fields from record
    isEmailVerified: false,
    emailVerifiedAt: "",
    tempStudentId: "",
    currentStep: 1,
    isCompleted: false,
    isDraft: true,
    lastSavedStep: 0,
    hasApplication: false
  });

  const isAdmin = [ROLES.ADMIN, ROLES.SUPER_ADMIN].includes(user?.role);
  const isStudent = user?.role === 'student' || user?.role === ROLES.STUDENT;
  const isAgent = [ROLES.AGENT, ROLES.AGENT_STAFF].includes(user?.role);
  const isCounsellor = [ROLES.COUNSELLOR, ROLES.COUNSELLOR_STAFF].includes(user?.role);

  // Agency/Ownership logic to determine if the user can edit this student
  const userAgentId = user?.role === ROLES.AGENT ? user?._id : user?.agent_id;
  const isAgencyOwner = isAgent && userAgentId && (
    studentData.agentId === userAgentId ||
    studentData.referrerObjectId === userAgentId ||
    studentData.referredBy === userAgentId
  );

  const isSpecificOwner = (isAgent || isCounsellor) && (
    studentData.addedBy === user?._id ||
    (user?._id && studentData.referredBy === user?._id) ||
    (user?.uniqueId && studentData.referredBy === user?.uniqueId)
  );

  const canEdit = isAdmin || isStudent || isAgencyOwner || isSpecificOwner;

  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const toast = useToast();

  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [countries, setCountries] = useState([]);
  const isManualScroll = useRef(false);
  const scrollTimeout = useRef(null);
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [issueApplicationId, setIssueApplicationId] = useState("");
  const fileInputRef = useRef(null);
  const [uploadingAppId, setUploadingAppId] = useState(null);
  const [deleteLetterConfirm, setDeleteLetterConfirm] = useState(null);
  const [deletingLetter, setDeletingLetter] = useState(false);

  const normalizeDateForInput = (value) => {
    if (!value) return "";
    if (typeof value === 'string') {
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
      if (value.includes('T')) return value.split('T')[0];
    }

    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "";
    return parsed.toISOString().split('T')[0];
  };

  const handleEditToggle = () => {
    setIsEditing(true);
    setEditData({
      ...studentData,
      dob: normalizeDateForInput(studentData.dob),
      passport_expiry: normalizeDateForInput(studentData.passport_expiry),
      examDate: normalizeDateForInput(studentData.examDate),
    });
  };

  const handleEditCancel = () => {
    setIsEditing(false);
    setEditData({});
  };

  const handleScoreChange = (key, val) => {
    // Allow only numeric and decimal point
    let cleanVal = val.replace(/[^0-9.]/g, '');
    
    // Allow only one decimal point
    const parts = cleanVal.split('.');
    if (parts.length > 2) {
      cleanVal = parts[0] + '.' + parts.slice(1).join('');
    }

    // New: Limit to one decimal place
    if (parts.length === 2 && parts[1].length > 1) {
      cleanVal = parts[0] + '.' + parts[1].slice(0, 1);
    }

    // Limit to max 9.9
    if (cleanVal !== "" && !isNaN(cleanVal)) {
      const num = parseFloat(cleanVal);
      if (num > 9.9) {
        return; 
      }
    }

    setEditData(prev => ({ ...prev, [key]: cleanVal }));
  };

  const handleEditSave = async () => {
    // — Centralized validation (studentValidation.js) —
    // — Strict Logical Validation (Even for Admins) —
    const today = new Date().toISOString().split('T')[0];
    if (editData.dob && editData.dob > today) {
      toast.error("Date of Birth cannot be in the future!");
      return;
    }
    if (editData.examDate && editData.examDate > today) {
      toast.error("Exam Date cannot be in the future!");
      return;
    }

    // — Required Fields Validation (Bypassed for Admins and Counsellors) —
    if (!isAdmin && !isCounsellor) {
      const errors = validateStudentEdit(editData);
      if (Object.keys(errors).length > 0) {
        toast.error(Object.values(errors)[0]);
        return;
      }
    }

    setSavingEdit(true);
    try {
      // Translate frontend alias keys → backend MongoDB schema field names
      const payload = {
        firstName: editData.firstName,
        lastName: editData.lastName,
        email: editData.email,
        phone: editData.mobile,
        countryCode: editData.c_code,
        fatherName: editData.father,
        motherName: editData.mother,
        dateOfBirth: editData.dob,
        firstLanguage: editData.first_language,
        nationality: editData.nationality,
        passportNumber: editData.passport_number,
        passportExpiry: editData.passport_expiry,
        maritalStatus: editData.marital_status,
        gender: editData.gender,
        address: editData.home_address,
        city: editData.city,
        state: editData.state,
        country: editData.country,
        postalCode: editData.zipcode,
        homeContactNumber: editData.home_contact_number,
        // Education
        academicLevel: editData.academicLevel,
        educationCountry: editData.educationCountry,
        highestLevel: editData.highestLevel,
        gradingScheme: editData.gradingScheme,
        gradeAverage: editData.gradeAverage,
        // NEET & Transfer
        neetYear: editData.neet_year,
        neetMarks: editData.neet_marks,
        neetRank: editData.neet_rank,
        transferProgram: editData.transfer_program,
        transferYear: editData.transfer_year,
        transferGrade: editData.transfer_grade,
        transferCountry: editData.transfer_country,
        qualifications: editData.qualifications,
        // Test Scores
        examType: editData.examType,
        examDate: editData.examDate,
        listeningScore: editData.listeningScore,
        readingScore: editData.readingScore,
        writingScore: editData.writingScore,
        speakingScore: editData.speakingScore,
        overallScore: editData.overallScore,
        // Background
        visaRefusal: editData.visaRefusal,
        studyPermit: editData.studyPermit,
        backgroundDetails: editData.backgroundDetails,
      };

      if (isStudent) {
        await studentService.updateMyProfile(payload);
      } else {
        await studentService.updateStudent(id, payload);
      }
      toast.success(isStudent ? "Profile updated successfully!" : "Student updated successfully!");
      setIsEditing(false);
      await fetchStudentData();
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.response?.data?.message || "Something went wrong while updating student.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleIssueLetter = (appId) => {
    setIssueApplicationId(appId);
    setIsIssueModalOpen(true);
  };

  const handleManualUploadTrigger = (appId) => {
    setUploadingAppId(appId);
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file || !uploadingAppId) return;

    try {
      setLoading(true);
      const formData = new FormData();
      formData.append('admissionLetter', file);
      
      const res = await applicationService.uploadAdmissionLetter(uploadingAppId, formData);
      if (res.success) {
        toast.success("Admission letter uploaded successfully!");
        await fetchStudentData();
      }
    } catch (err) {
      toast.error(err.message || "Upload failed");
    } finally {
      setLoading(false);
      setUploadingAppId(null);
      e.target.value = ''; // Reset input
    }
  };

  const handleDeleteAdmissionLetter = async () => {
    if (!deleteLetterConfirm) return;
    try {
      setDeletingLetter(true);
      const { appId, letterRecordId } = deleteLetterConfirm;

      // 1. If it's a template-generated letter, delete from vault
      if (letterRecordId) {
        await documentService.deleteAdmissionLetter(letterRecordId);
      }

      // 2. ALWAYS ensure it is removed from the application array as well
      // This solves the bug where issued letters remained visible on the profile after vault deletion
      if (appId) {
        await applicationService.removeAdmissionLetter(appId);
      }

      toast.success("Admission letter deleted successfully");
      await fetchStudentData();
    } catch (err) {
      toast.error(err.message || "Deletion failed");
    } finally {
      setDeletingLetter(false);
      setDeleteLetterConfirm(null);
    }
  };

  const handleLogout = () => {
    dispatch(logout());
    navigate('/login');
  };



  const [referrerName, setReferrerName] = useState("");
  const [referrerRole, setReferrerRole] = useState("");

  // Ensure profile page always opens from top when navigated from dashboard cards/buttons
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });

    const dashboardScrollRoot = document.querySelector('.h-screen.overflow-x-hidden.overflow-y-auto');
    if (dashboardScrollRoot) {
      dashboardScrollRoot.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, []);

  // Fetch countries for dropdowns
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

  // Fetch student data on component mount
  useEffect(() => {
    fetchStudentData();
  }, [id]);

  const fetchStudentData = async () => {
    try {
      setLoading(true);
      const response = await studentService.getStudentById(id);

      // The API returns student data in response.data.data.student
      const studentInfo = response?.data?.data?.student || response?.data?.student || response?.data;

      if (studentInfo) {
        setStudentData({
          _id: studentInfo._id,
          id: studentInfo.id || studentInfo._id,
          firstName: studentInfo.firstName || "",
          lastName: studentInfo.lastName || "",
          email: studentInfo.email || "",
          mobile: studentInfo.phone || studentInfo.mobile || "",
          c_code: studentInfo.countryCode || studentInfo.c_code || "91",
          father: studentInfo.fatherName || studentInfo.father || "",
          mother: studentInfo.motherName || studentInfo.mother || "",
          dob: studentInfo.dateOfBirth || studentInfo.dob || "",
          first_language: studentInfo.firstLanguage || studentInfo.first_language || "",
          nationality: studentInfo.nationality || "",
          passport_number: studentInfo.passportNumber || studentInfo.passport_number || "",
          passport_expiry: studentInfo.passportExpiry || studentInfo.passport_expiry || "",
          marital_status: studentInfo.maritalStatus || studentInfo.marital_status || "Single",
          gender: studentInfo.gender || "Male",
          home_address: studentInfo.address || studentInfo.home_address || "",
          city: studentInfo.city || "",
          state: studentInfo.state || "",
          country: studentInfo.country || "",
          zipcode: studentInfo.postalCode || studentInfo.zipcode || "",
          home_contact_number: studentInfo.home_contact_number || "",
          referredBy: studentInfo.referredBy || "",
          referrerUniqueId: studentInfo.referrerUniqueId || "",
          // Extra fields mapping
          isEmailVerified: studentInfo.isEmailVerified || false,
          emailVerifiedAt: studentInfo.emailVerifiedAt || "",
          tempStudentId: studentInfo.tempStudentId || "",
          currentStep: studentInfo.currentStep || 1,
          isCompleted: studentInfo.isCompleted || false,
          isDraft: studentInfo.isDraft || false,
          lastSavedStep: studentInfo.lastSavedStep || 0,
          status: studentInfo.status || "",
          createdAt: studentInfo.createdAt || "",
          updatedAt: studentInfo.updatedAt || "",
          // Academic
          academicLevel: studentInfo.academicLevel || "",
          educationCountry: studentInfo.educationCountry || studentInfo.country || "",
          highestLevel: studentInfo.highestLevel || "",
          gradingScheme: studentInfo.gradingScheme || "",
          gradeAverage: studentInfo.gradeAverage || "",
          // NEET
          neet_year: studentInfo.neetYear || studentInfo.neet_year || "",
          neet_marks: studentInfo.neetMarks || studentInfo.neet_marks || "",
          neet_rank: studentInfo.neetRank || studentInfo.neet_rank || "",
          // Transfer
          transfer_program: studentInfo.transferProgram || studentInfo.transfer_program || "",
          transfer_year: studentInfo.transferYear || studentInfo.transferYearSemester || studentInfo.transfer_year || "",
          transfer_grade: studentInfo.transferGrade || studentInfo.transfer_grade || "",
          transfer_country: studentInfo.transferCountry || studentInfo.transfer_country || "",
          // Qualifications
          qualifications: (studentInfo.qualifications && studentInfo.qualifications.length > 0) 
            ? studentInfo.qualifications 
            : [
                { qualification: '10th', board: '', year: '', physics: '', chemistry: '', biology: '', score: '', percentile: '' },
                { qualification: '12th', board: '', year: '', physics: '', chemistry: '', biology: '', score: '', percentile: '' },
              ],
          // Test Scores
          examType: studentInfo.examType || "",
          examDate: studentInfo.examDate || "",
          listeningScore: studentInfo.listeningScore || "",
          readingScore: studentInfo.readingScore || "",
          writingScore: studentInfo.writingScore || "",
          speakingScore: studentInfo.speakingScore || "",
          overallScore: studentInfo.overallScore || "",
          // Background
          visaRefusal: studentInfo.visaRefusal || "",
          studyPermit: studentInfo.studyPermit || "",
          backgroundDetails: studentInfo.backgroundDetails || "",
          documents: studentInfo.documents || {},
          applications: studentInfo.applications || [], // Map applications from API response
          hasApplication: studentInfo.applications && studentInfo.applications.length > 0
        });

        // Set Referrer Info from backend data
        setReferrerName(studentInfo.referredByName || "Direct");
        setReferrerRole(studentInfo.referredByRole || "");

        // Find letter record IDs for deletion
        if (studentInfo.applications) {
          try {
            const res = await documentService.getIssuedAdmissionLetters({ studentId: id, limit: 100 });
            if (res.success) {
              const letters = res.data || [];
              const updatedApps = studentInfo.applications.map(app => {
                const foundLetter = letters.find(l => l.applicationId?._id === app._id || l.applicationId === app._id);
                if (foundLetter) {
                  return { ...app, letterRecordId: foundLetter._id };
                }
                return app;
              });
              setStudentData(prev => ({ ...prev, applications: updatedApps }));
            }
          } catch (e) {
            console.error("Failed to sync letter record IDs", e);
          }
        }
      }
    } catch (err) {
      console.error('Error fetching student:', err);
      setError('Failed to load student data');
    } finally {
      setLoading(false);
    }
  };


  // Calculate missing documents
  useEffect(() => {
    if (studentData && studentData.documents) {
      const uploadedKeys = Object.keys(studentData.documents).filter(key => studentData.documents[key]);
      const missing = REQUIRED_STUDENT_DOCUMENTS.filter(doc => !uploadedKeys.includes(doc.key)).map(d => d.label);
      setMissingDocs(missing);
    }
  }, [studentData]);

  // Construct backend URL helper
  const getFullUrl = (url) => {
    if (!url || typeof url !== 'string') return '';
    if (url.startsWith('http')) return url;
    const backendUrl = import.meta.env.VITE_API_URL?.replace('/api', '');
    // Remove leading slash from url if present
    const cleanUrl = url.startsWith('/') ? url.slice(1) : url;
    return `${backendUrl}/${cleanUrl}`;
  };

  const handleTabClick = (tab, ref) => {
    isManualScroll.current = true;
    setActiveTab(tab);
    ref.current?.scrollIntoView({ behavior: "smooth" });

    // Clear any existing timeout
    if (scrollTimeout.current) clearTimeout(scrollTimeout.current);

    // Set a timeout to unlock observer after smooth scroll completes (~800ms)
    scrollTimeout.current = setTimeout(() => {
      isManualScroll.current = false;
    }, 800);
  };

  // Scroll Spy Implementation
  useEffect(() => {
    // Wait until loading is finished so section IDs exist in DOM
    if (loading) return;

    const sectionIds = ["general", "education", "testScores", "backgroundInfo", "uploadDocs", "applications"];

    const observerOptions = {
      root: null,
      rootMargin: '-150px 0px -50% 0px', // Balanced trigger area (from header down to middle-ish)
      threshold: 0
    };

    const observerCallback = (entries) => {
      // Prioritize manual clicks
      if (isManualScroll.current) return;

      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          setActiveTab(entry.target.id);
        }
      });
    };

    const observer = new IntersectionObserver(observerCallback, observerOptions);

    // Initial check for sections
    setTimeout(() => {
      sectionIds.forEach((id) => {
        const element = document.getElementById(id);
        if (element) observer.observe(element);
      });
    }, 500); // Small delay to ensure render

    // Separate Bottom-of-Page handler for short terminal sections
    const handleScroll = () => {
      if (isManualScroll.current) return;

      const windowHeight = window.innerHeight;
      const scrollY = window.scrollY;
      const docHeight = document.documentElement.scrollHeight;

      // If we are within 300px of bottom, force the last tab (handles short sections/large screens)
      if (windowHeight + scrollY >= docHeight - 300) {
        setActiveTab("applications");
      }
    };

    window.addEventListener('scroll', handleScroll);
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', handleScroll);
    };
  }, [loading]);

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen bg-gray-100">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col justify-center items-center min-h-screen bg-gray-100">
        <div className="text-red-600 text-xl font-semibold mb-4">{error}</div>
        <button
          onClick={() => navigate('/students')}
          className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
        >
          Back to Students
        </button>
      </div>
    );
  }

  const ongoingApps = (studentData.applications || []).filter(app => app.paymentStatus === 'paid');
  const historyApps = (studentData.applications || []).filter(app => app.paymentStatus !== 'paid');

  const renderAppCard = (app, idx) => (
    <div key={idx} className="p-6 bg-white border border-gray-100 rounded-xl hover:shadow-2xl hover:border-blue-200 transition-all group flex flex-col justify-between relative overflow-hidden">
      {/* Top Status Bar */}
      <div className="flex justify-between items-start mb-4 relative z-10">
        <div className="space-y-1">
          <span className="text-[10px] font-black bg-blue-50 text-blue-600 px-2.5 py-1 rounded-full border border-blue-100 uppercase tracking-tighter">
            {app.applicationNo}
          </span>
          <h5 className="font-black text-gray-900 leading-tight mt-1 text-base">
            {app.programSnapshot?.programName}
          </h5>
          <p className="text-xs font-bold text-gray-500 uppercase flex items-center gap-1.5">
            <Globe className="w-3 h-3" />
            {app.programSnapshot?.universityName}
            <span className="text-gray-300 mx-1">•</span>
            {app.programSnapshot?.location || (app.universityId?.address ? (app.universityId.city + ', ' + app.universityId.country) : 'Location N/A')}
          </p>
        </div>
        {(() => {
          const isCancelled = app.stage === 'Cancelled' ||
            app.applicationStatus?.toLowerCase() === 'cancelled' ||
            app.paymentStatus?.toLowerCase() === 'cancelled';
          return (
            <div className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest border shadow-sm ${isCancelled ? 'bg-red-50 text-red-700 border-red-100' :
              app.stage === 'Arrival' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-blue-50 text-blue-700 border-blue-100'
              }`}>
              {isCancelled ? 'Cancelled' : (app.stage || 'Applied')}
            </div>
          );
        })()}
      </div>

      {/* Details Grid */}
      <div className="grid grid-cols-2 gap-4 py-4 border-t border-b border-gray-50 my-2 relative z-10">
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Intake</p>
          <p className="text-xs font-black text-gray-700">{app.intake || app.programId?.intake || 'N/A'}</p>
        </div>
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Payment Status</p>
          <div className="flex items-center gap-1.5">
            <div className={`w-1.5 h-1.5 rounded-full ${app.paymentStatus === 'paid' ? 'bg-emerald-500' : 'bg-amber-500'}`}></div>
            <p className="text-xs font-black text-gray-700 uppercase tracking-tighter">{app.paymentStatus || 'Pending'}</p>
          </div>
        </div>
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Applied On</p>
          <div className="flex items-center gap-1.5 text-gray-700">
            <Calendar className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-xs font-black">{new Date(app.createdAt).toLocaleDateString()}</span>
          </div>
        </div>
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Course Level</p>
          <p className="text-xs font-black text-gray-700">{app.programSnapshot?.courseLevel || 'N/A'}</p>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between mt-4 relative z-10">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-gray-50 flex items-center justify-center border border-gray-100">
            <FileText className="w-4 h-4 text-gray-400" />
          </div>
          <span className="text-[10px] font-bold text-gray-400 uppercase">Snapshot Locked</span>
        </div>
        <button
          onClick={() => setSelectedApp(app)}
          className="px-4 py-2 bg-gray-900 text-white rounded-lg text-[10px] font-black uppercase tracking-widest flex items-center gap-2 hover:bg-blue-600 transition-all shadow-lg shadow-gray-200"
          style={{ cursor: 'pointer' }}
        >
          Details
          <ExternalLink className="w-3 h-3" />
        </button>
      </div>

      {/* Subtle background decoration */}
      <div className="absolute top-0 right-0 -mr-8 -mt-8 w-32 h-32 bg-blue-50 rounded-full opacity-20 group-hover:opacity-40 transition-opacity"></div>
    </div>
  );

  return (
    <>
      <div className="w-full px-6 pt-6">
        <PageHeader
          breadcrumbs={
            isStudent
              ? [
                { label: 'Dashboard', link: '/dashboard' },
                { label: 'My Profile' }
              ]
              : [
                { label: 'Dashboard', link: '/dashboard' },
                { label: 'Students List', link: '/students' },
                { label: 'Student Details' }
              ]
          }
        />
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">

          <h1 className="text-2xl font-bold text-gray-800">
            Student Details
          </h1>

          <div className="flex flex-col md:flex-row gap-2 w-full md:w-auto items-stretch md:items-center">
            {!isEditing && canEdit && !forceReadOnly && (
              <button
                onClick={handleEditToggle}
                className="w-full md:w-auto px-4 py-2 bg-blue-50 text-blue-700 text-sm font-bold rounded-xl border border-blue-100 hover:bg-blue-100 flex items-center justify-center gap-2"
              >
                <Edit className="w-4 h-4" /> Edit Profile
              </button>
            )}

            {isEditing && (
              <span className="w-full md:w-auto px-3 py-2 bg-blue-50 text-blue-700 text-xs font-bold rounded-xl border border-blue-100 uppercase tracking-wider text-center">
                Editing Mode
              </span>
            )}

            <span className="hidden md:inline px-3 py-1 bg-green-50 text-green-700 text-xs font-bold rounded-full border border-green-100 uppercase tracking-wider h-fit">
              Active Profile
            </span>

          </div>
        </div>
      </div>
      {/* Top Section - Navigation Pills (Sticky Navigation with Card Styling) */}
      <div className="sticky top-14 md:top-[45px] z-40 py-3 md:py-4 transition-all">
        <div className="w-full px-6">

          {/* Card same rahega md+ pe */}
          <div className="
      bg-white rounded-lg shadow-md border border-gray-100
      animate-in fade-in slide-in-from-top-4 duration-500
      
      p-2.5 md:p-5
    ">

            <div className="
        flex flex-nowrap gap-2 md:gap-4
        md:justify-center justify-start
        overflow-x-auto no-scrollbar w-full
      ">

              {[
                { id: "general", label: "General Information", ref: generalRef },
                { id: "education", label: "Education History", ref: educationRef },
                { id: "testScores", label: "Test Scores", ref: testScoresRef },
                { id: "backgroundInfo", label: "Background Info", ref: backgroundRef },
                { id: "uploadDocs", label: "Documents", ref: uploadRef },
                // { id: "applications", label: "Applied Programs", ref: applicationsRef },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => handleTabClick(tab.id, tab.ref)}
                  className={`
              whitespace-nowrap rounded-full border shadow-sm
              transition-all duration-300
              
              px-4 md:px-6
              py-2
              text-[10px] md:text-xs
              font-black uppercase tracking-widest
              
              ${activeTab === tab.id
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-indigo-200"
                      : "bg-gray-50 text-gray-400 border-gray-100 hover:border-indigo-400 hover:text-indigo-600"
                    }
            `}
                >
                  {tab.label}
                </button>
              ))}

            </div>

          </div>

        </div>
      </div>
      <div className="w-full px-4 sm:px-6 space-y-6 mt-6">
        {/* Missing Documents Alert - Same as Agent Profile */}
        {missingDocs.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-6 flex flex-col sm:flex-row items-center sm:items-start gap-3 sm:gap-4 shadow-sm animate-in fade-in slide-in-from-top-4 duration-500">
            <div className="p-2 bg-amber-100 rounded-full text-amber-600 shrink-0">
              <AlertCircle className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="w-full bg-white/60 border border-amber-100 rounded-xl p-3 sm:p-4">
              <h4 className="text-lg font-bold text-amber-900 mb-1">Action Required: Complete Student Profile</h4>
              <p className="text-sm text-amber-700 mb-2">This student profile is missing required documents. Please upload them to ensure full verification and application readiness.</p>
              <div className="flex flex-wrap gap-2">
                {missingDocs.map(doc => (
                  <span key={doc} className="px-2 py-1 bg-amber-100 text-amber-800 text-xs font-bold rounded-md border border-amber-200 uppercase tracking-tighter">
                    {doc}
                  </span>
                ))}
              </div>
              <button
                onClick={() => handleTabClick('uploadDocs', uploadRef)}
                className="mt-3 w-full sm:w-auto text-sm font-bold text-amber-800 hover:text-amber-900 underline decoration-2 underline-offset-2 text-left"
              >
                Jump to Documents Section &rarr;
              </button>
            </div>
          </div>
        )}


        <div className="flex flex-col lg:flex-row gap-6">
          {/* Left Column - Profile Card */}
          <div ref={profileRef} className="lg:w-1/3 xl:w-1/4 scroll-mt-40">
            <div className="bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden lg:sticky lg:top-36">
              <div className="h-24 bg-gradient-to-r from-blue-700 to-blue-900"></div>
              <div className="px-6 pb-8">
                <div className="relative flex justify-center -mt-12 mb-4">
                  <div className="p-1 bg-white rounded-full shadow-lg">
                    <div className="bg-blue-50 rounded-full w-24 h-24 overflow-hidden flex items-center justify-center border-2 border-white">
                      {(() => {
                        const docs = studentData.documents || {};
                        // Robust check: find any key that includes 'photo' and has a value
                        const photoKey = Object.keys(docs).find(k => k.toLowerCase().includes('photo') && docs[k]);

                        let url = photoKey ? docs[photoKey] : null;

                        // Handle object format (from public uploads) vs string format (from manual uploads)
                        if (url && typeof url === 'object' && url.documentUrl) {
                          url = url.documentUrl;
                        }

                        if (url) {
                          return (
                            <img
                              src={getFullUrl(url)}
                              alt="Profile"
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.target.style.display = 'none';
                                e.target.parentElement.innerHTML = '<div class="w-16 h-16 text-blue-600 flex items-center justify-center"><svg class="w-16 h-16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg></div>';
                              }}
                            />
                          );
                        }
                        return <UserCircle2 className="w-16 h-16 text-blue-600" />;
                      })()}
                    </div>
                  </div>
                </div>
                <div className="text-center">
                  <h2 className="text-xl font-bold text-gray-900">
                    {studentData.firstName} {studentData.lastName}
                  </h2>
                  <p className="text-gray-500 text-sm break-all">{studentData.email}</p>

                </div>

                <div className="mt-8 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 text-sm border-b border-gray-50 pb-3">
                    <span className="text-gray-500 flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5" /> Phone
                    </span>
                    <span className="text-gray-900 font-medium font-mono break-all">+{studentData.c_code} {studentData.mobile}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 text-sm border-b border-gray-50 pb-3">
                    <span className="text-gray-500 flex items-center gap-2">
                      <User className="w-3.5 h-3.5" /> Gender
                    </span>
                    <span className="text-gray-900 font-medium">{studentData.gender}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 text-sm">
                    <span className="text-gray-500 flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5" /> DOB
                    </span>
                    <span className="text-gray-900 font-medium">{studentData.dob ? new Date(studentData.dob).toLocaleDateString() : "N/A"}</span>
                  </div>
                </div>

                {/* Sidebar Actions: Referral Info (Admin/Agent) OR Student Actions (Student) */}
                <div className="mt-8 pt-6 border-t border-gray-200">
                  {isStudent ? (
                    <div className="flex flex-col gap-3">
                      <button
                        onClick={() => navigate('/change-password')}
                        className="w-full flex items-center gap-3 px-4 py-3 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 hover:text-blue-600 transition-all font-semibold shadow-sm group"
                      >
                        <div className="p-2 bg-gray-100 rounded-lg group-hover:bg-blue-100 group-hover:text-blue-600 transition-colors">
                          <KeyRound className="w-4 h-4" />
                        </div>
                        Change Password
                      </button>

                      <button
                        onClick={() => setLogoutConfirm(true)}
                        className="w-full flex items-center gap-3 px-4 py-3 bg-white border border-red-100 text-red-600 rounded-xl hover:bg-red-50 hover:border-red-200 transition-all font-semibold shadow-sm group"
                      >
                        <div className="p-2 bg-red-50 rounded-lg group-hover:bg-red-100 transition-colors">
                          <LogOut className="w-4 h-4" />
                        </div>
                        Logout
                      </button>
                    </div>
                  ) : (
                    <div>
                      {isAdmin && studentData.hasApplication && (
                        <div className="mb-6">
                          <button
                            onClick={() => navigate(`/students/${id}/payments`)}
                            className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-all font-semibold shadow-lg shadow-indigo-200 group"
                          >
                            <FiDollarSign className="w-4 h-4" /> Manage Payments
                          </button>
                        </div>
                      )}
                      <div className="space-y-3">
                        <div className="text-gray-900 font-bold text-[13px] border-b border-gray-100 pb-2 uppercase tracking-wide">
                          Referral Details
                        </div>
                        
                        <div className="space-y-1.5 px-0.5">
                          <div className="flex items-center gap-1.5 text-[13px]">
                            <span className="text-gray-400 font-bold">ID:</span>
                            <span className="text-blue-600 font-bold font-mono">
                              {studentData.referrerUniqueId || studentData.referredBy || "DIRECT_ENTRY"}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 text-[13px]">
                            <span className="text-gray-400 font-bold">Name:</span>
                            <span className="text-gray-900 font-extrabold">
                              {referrerName}
                            </span>
                          </div>

                          {referrerRole && (
                            <div className="flex items-center gap-1.5 text-[13px]">
                              <span className="text-gray-400 font-bold">Role:</span>
                              <span className="text-gray-500 font-semibold italic">
                                {referrerRole}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                    </div>
                  )}
                </div>

                {!explicitId && (
                  <div className="mt-8">
                    <button
                      onClick={() => navigate('/students')}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3 border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors text-sm font-semibold"
                    >
                      <Home className="w-4 h-4" /> Back to Students
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column - Main Details Content */}
          <div className="lg:w-2/3 xl:w-3/4 space-y-8 pb-20">
            {/* General Information */}
            <div id="general" ref={generalRef} className="scroll-mt-36 md:scroll-mt-40">
              <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
                <div className="bg-gray-50 px-4 sm:px-8 py-4 border-b border-gray-100 flex items-center justify-between">
                  <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <User className="text-blue-600 w-5 h-5" /> Personal Details
                  </h3>
                </div>
                <div className="p-4 sm:p-8">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <EditableField
                      label="First Name"
                      value={isEditing ? editData.firstName : studentData.firstName}
                      onChange={(val) => setEditData({ ...editData, firstName: val })}
                      isEditing={isEditing}
                      forceReadOnly={!(isAdmin || isCounsellor)}
                      validationType="alpha"
                    />
                    <EditableField
                      label="Last Name"
                      value={isEditing ? editData.lastName : studentData.lastName}
                      onChange={(val) => setEditData({ ...editData, lastName: val })}
                      isEditing={isEditing}
                      validationType="alpha"
                    />
                    <EditableField
                      label="Email Address"
                      value={isEditing ? editData.email : studentData.email}
                      onChange={(val) => setEditData({ ...editData, email: val })}
                      isEditing={isEditing}
                      forceReadOnly={!(isAdmin || isCounsellor)}
                      type="email"
                      icon={Mail}
                    />
                    <PhoneField
                      label="Contact Number"
                      countryCodeName="c_code"
                      phoneName="mobile"
                      data={isEditing ? editData : studentData}
                      isEditing={isEditing}
                      onChange={(key, val) => setEditData({ ...editData, [key]: val })}
                      countries={countries}
                      icon={Phone}
                    />
                    <EditableField
                      label="Father Name"
                      value={isEditing ? editData.father : studentData.father}
                      onChange={(val) => setEditData({ ...editData, father: val })}
                      isEditing={isEditing}
                      validationType="alpha"
                    />
                    <EditableField
                      label="Mother Name"
                      value={isEditing ? editData.mother : studentData.mother}
                      onChange={(val) => setEditData({ ...editData, mother: val })}
                      isEditing={isEditing}
                      validationType="alpha"
                    />
                    <EditableField
                      label="Marital Status"
                      value={isEditing ? editData.marital_status : studentData.marital_status}
                      onChange={(val) => setEditData({ ...editData, marital_status: val })}
                      isEditing={isEditing}
                      type="select"
                      options={["Single", "Married", "Divorced", "Widowed"]}
                    />
                    <EditableField
                      label="Gender"
                      value={isEditing ? editData.gender : studentData.gender}
                      onChange={(val) => setEditData({ ...editData, gender: val })}
                      isEditing={isEditing}
                      type="select"
                      options={["Male", "Female", "Other"]}
                      icon={User}
                    />
                    <EditableField
                      label="First Language"
                      value={isEditing ? editData.first_language : studentData.first_language}
                      onChange={(val) => setEditData({ ...editData, first_language: val })}
                      isEditing={isEditing}
                      validationType="alpha"
                    />
                    <EditableField
                      label="Date of Birth"
                      value={isEditing ? editData.dob : studentData.dob}
                      onChange={(val) => setEditData({ ...editData, dob: val })}
                      isEditing={isEditing}
                      type="date"
                      max={new Date().toISOString().split("T")[0]}
                    />
                  </div>

                  <div className="mt-10 pt-6 border-t border-gray-100">
                    <h4 className="text-gray-900 font-bold mb-6 flex items-center gap-2">
                      <FileText className="text-blue-600 w-5 h-5" /> Passport & Verification
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      <EditableField
                        label="Passport Number"
                        value={isEditing ? editData.passport_number : studentData.passport_number}
                        onChange={(val) => setEditData({ ...editData, passport_number: val })}
                        isEditing={isEditing}
                      />
                      <EditableField
                        label="Passport Expiry"
                        value={isEditing ? editData.passport_expiry : studentData.passport_expiry}
                        onChange={(val) => setEditData({ ...editData, passport_expiry: val })}
                        isEditing={isEditing}
                        type="date"
                      />
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Email Verification</label>
                        <div className={`rounded-xl px-4 py-3 text-sm font-bold flex items-center gap-2 ${studentData.isEmailVerified ? "bg-green-50 text-green-700 border border-green-200" : "bg-red-50 text-red-700 border border-red-200"} h-[46px]`}>
                          {studentData.isEmailVerified ? <CheckCircle2 className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                          {studentData.isEmailVerified ? "Verified" : "Unverified"}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-10 pt-6 border-t border-gray-100">
                    <h4 className="text-gray-900 font-bold mb-6 flex items-center gap-2">
                      <MapPin className="text-blue-600 w-5 h-5" /> Address Information
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      <div className="md:col-span-2 lg:col-span-3">
                        <EditableField
                          label="Residential Address"
                          value={isEditing ? editData.home_address : studentData.home_address}
                          onChange={(val) => setEditData({ ...editData, home_address: val })}
                          isEditing={isEditing}
                        />
                      </div>
                      <EditableField
                        label="City"
                        value={isEditing ? editData.city : studentData.city}
                        onChange={(val) => setEditData({ ...editData, city: val })}
                        isEditing={isEditing}
                        validationType="alpha"
                      />
                      <EditableField
                        label="State / Province"
                        value={isEditing ? editData.state : studentData.state}
                        onChange={(val) => setEditData({ ...editData, state: val })}
                        isEditing={isEditing}
                        validationType="alpha"
                      />
                      <EditableField
                        label="Postal Code"
                        value={isEditing ? editData.zipcode : studentData.zipcode}
                        onChange={(val) => setEditData({ ...editData, zipcode: val })}
                        isEditing={isEditing}
                        validationType="number"
                      />
                      <EditableField
                        label="Country"
                        value={isEditing ? editData.country : studentData.country}
                        onChange={(val) => setEditData({ ...editData, country: val })}
                        isEditing={isEditing}
                        type="select"
                        options={countries.map(c => c.name)}
                        icon={Globe}
                      />
                      <EditableField
                        label="Nationality"
                        value={isEditing ? editData.nationality : studentData.nationality}
                        onChange={(val) => setEditData({ ...editData, nationality: val })}
                        isEditing={isEditing}
                        type="select"
                        options={countries.map(c => c.name)}
                        icon={Globe}
                      />
                    </div>
                  </div>

                  <div className="mt-10 pt-6 border-t border-gray-100 bg-gray-50/30 -mx-4 sm:-mx-8 px-4 sm:px-8 pb-4 rounded-b-2xl">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-center sm:text-left">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">Status</label>
                        <div className="text-xs font-bold text-gray-700 uppercase flex items-center justify-center sm:justify-start gap-1.5">
                          <div className={`w-2 h-2 rounded-full ${studentData.status === 'active' ? 'bg-green-500' : 'bg-gray-400'} shadow-sm`}></div>
                          {studentData.status || "N/A"}
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">Last Updated</label>
                        <div className="text-[10px] font-medium text-gray-500">{studentData.updatedAt ? new Date(studentData.updatedAt).toLocaleString() : "N/A"}</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Education History */}
            <div id="education" ref={educationRef} className="scroll-mt-36 md:scroll-mt-40">
              <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
                <div className="bg-gray-50 px-4 sm:px-8 py-4 border-b border-gray-100">
                  <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <GraduationCap className="text-blue-600 w-5 h-5" /> Academic & Education Details
                  </h3>
                </div>
                <div className="p-4 sm:p-8 space-y-10">
                  {/* Summary Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    <EditableField
                      label="Education Country"
                      value={isEditing ? editData.educationCountry : studentData.educationCountry}
                      onChange={(val) => setEditData({ ...editData, educationCountry: val })}
                      isEditing={isEditing}
                      type="select"
                      options={countries.map(c => c.name)}
                    />
                    <EditableField
                      label="Grading Scheme"
                      value={isEditing ? editData.gradingScheme : studentData.gradingScheme}
                      onChange={(val) => setEditData({ ...editData, gradingScheme: val })}
                      isEditing={isEditing}
                      type="select"
                      options={["Percentage", "CGPA", "GPA", "Grade"]}
                    />
                    <EditableField
                      label="Grade Average"
                      value={isEditing ? editData.gradeAverage : studentData.gradeAverage}
                      onChange={(val) => setEditData({ ...editData, gradeAverage: val })}
                      isEditing={isEditing}
                      validationType="decimal"
                    />
                  </div>

                  {/* Qualifications Table */}
                  <div className="border-t border-gray-100 pt-8">
                    <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-6 flex items-center gap-2">
                       <div className="w-1.5 h-4 bg-blue-600 rounded-full"></div> Educational Qualifications
                    </h4>
                    <div className="overflow-x-auto rounded-xl border border-gray-200">
                      <table className="w-full text-sm text-left border-collapse min-w-[1000px]">
                        <thead className="bg-gray-50 border-b border-gray-200">
                          <tr className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                            <th className="px-6 py-4">Qualification</th>
                            <th className="px-6 py-4 w-[100px]">Board</th>
                            <th className="px-4 py-4 text-center">Year Of Passing</th>
                            <th className="px-3 py-4 text-center">Phy Marks</th>
                            <th className="px-3 py-4 text-center">Chem Marks</th>
                            <th className="px-3 py-4 text-center">Bio Marks</th>
                            <th className="px-3 py-4 text-center">%tile</th>
                            <th className="px-6 py-4 text-center">Score / Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {(isEditing ? editData.qualifications : studentData.qualifications)?.map((row, idx) => (
                            <tr key={idx} className="hover:bg-gray-50/50 transition-colors">
                              <td className="px-6 py-4 font-bold text-gray-900 bg-gray-50/30">{row.qualification}</td>
                              <td className="px-3 py-3 w-[100px]">
                                {isEditing ? (
                                  <input 
                                    className="w-full bg-white border border-blue-200 rounded-lg px-2 py-2 outline-none focus:ring-1 focus:ring-blue-500 text-xs font-semibold"
                                    value={row.board || ""} 
                                    placeholder="e.g., CBSE"
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val !== "" && !/^[a-zA-Z\s.]*$/.test(val)) return;
                                      const newQuals = [...editData.qualifications];
                                      newQuals[idx] = { ...newQuals[idx], board: val };
                                      setEditData({ ...editData, qualifications: newQuals });
                                    }}
                                  />
                                ) : (row.board || "-")}
                              </td>
                              <td className="px-3 py-3 text-center">
                                {isEditing ? (
                                  <input 
                                    className="w-full bg-white border border-blue-200 rounded-lg px-2 py-2 outline-none focus:ring-1 focus:ring-blue-500 text-xs font-semibold text-center"
                                    value={row.year || ""} 
                                    placeholder="YYYY"
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val !== "" && (!/^\d*$/.test(val) || val.length > 4)) return;
                                      if (val.length >= 1 && val[0] !== '2') return;
                                      if (val.length >= 2 && val[1] !== '0') return;
                                      
                                      const newQuals = [...editData.qualifications];
                                      newQuals[idx] = { ...newQuals[idx], year: val };
                                      setEditData({ ...editData, qualifications: newQuals });
                                    }}
                                  />
                                ) : (row.year || "-")}
                              </td>
                              <td className="px-2 py-3 text-center">
                                {isEditing ? (
                                  <input className="w-full bg-white border border-blue-200 rounded-lg px-1 py-2 text-center text-xs font-semibold" value={row.physics || ""} placeholder="0" onChange={(e) => {
                                    const val = e.target.value;
                                    if (val !== "" && !/^\d*\.?\d*$/.test(val)) return;
                                    const n = [...editData.qualifications]; n[idx] = { ...n[idx], physics: val }; setEditData({ ...editData, qualifications: n });
                                  }} />
                                ) : (row.physics || "-")}
                              </td>
                              <td className="px-2 py-3 text-center">
                                {isEditing ? (
                                  <input className="w-full bg-white border border-blue-200 rounded-lg px-1 py-2 text-center text-xs font-semibold" value={row.chemistry || ""} placeholder="0" onChange={(e) => {
                                    const val = e.target.value;
                                    if (val !== "" && !/^\d*\.?\d*$/.test(val)) return;
                                    const n = [...editData.qualifications]; n[idx] = { ...n[idx], chemistry: val }; setEditData({ ...editData, qualifications: n });
                                  }} />
                                ) : (row.chemistry || "-")}
                              </td>
                              <td className="px-2 py-3 text-center">
                                {isEditing ? (
                                  <input className="w-full bg-white border border-blue-200 rounded-lg px-1 py-2 text-center text-xs font-semibold" value={row.biology || ""} placeholder="0" onChange={(e) => {
                                    const val = e.target.value;
                                    if (val !== "" && !/^\d*\.?\d*$/.test(val)) return;
                                    const n = [...editData.qualifications]; n[idx] = { ...n[idx], biology: val }; setEditData({ ...editData, qualifications: n });
                                  }} />
                                ) : (row.biology || "-")}
                              </td>
                              <td className="px-2 py-3 text-center">
                                {isEditing ? (
                                  <input className="w-full bg-white border border-blue-200 rounded-lg px-1 py-2 text-center text-xs font-semibold" value={row.percentile || ""} placeholder="0.0" onChange={(e) => {
                                    const val = e.target.value;
                                    if (val !== "" && !/^\d*\.?\d*$/.test(val)) return;
                                    const n = [...editData.qualifications]; n[idx] = { ...n[idx], percentile: val }; setEditData({ ...editData, qualifications: n });
                                  }} />
                                ) : (row.percentile || "-")}
                              </td>
                              <td className="px-4 py-3 text-center">
                                {isEditing ? (
                                  <input className="w-full bg-white border border-blue-200 rounded-lg px-2 py-2 text-center text-xs font-black text-blue-600" value={row.score || ""} placeholder="450/600" onChange={(e) => {
                                    const val = e.target.value;
                                    if (val !== "" && !/^[\d/]*\.?[\d/]*$/.test(val)) return;
                                    const n = [...editData.qualifications]; n[idx] = { ...n[idx], score: val }; setEditData({ ...editData, qualifications: n });
                                  }} />
                                ) : <span className="font-bold text-gray-900">{row.score || "-"}</span>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* NEET & Transfer Detail Sections */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6">
                    {/* NEET Section */}
                    <div className="bg-gray-50/50 border border-gray-200 rounded-2xl p-6 relative group transition-all hover:border-blue-300">
                       <h4 className="text-xs font-bold text-gray-900 uppercase tracking-widest mb-6 flex items-center gap-2">
                         NEET Exam Information
                       </h4>
                       <div className="grid grid-cols-3 gap-4 relative z-10">
                          <div>
                            <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Passing Year</p>
                            {isEditing ? (
                              <input className="w-full bg-white border border-gray-300 rounded-lg px-2 py-2 text-sm font-bold text-gray-900 focus:ring-1 focus:ring-blue-500 outline-none" value={editData.neet_year || ""} onChange={(e) => setEditData({...editData, neet_year: e.target.value})} />
                            ) : <p className="text-sm font-bold text-gray-900">{studentData.neet_year || "N/A"}</p>}
                          </div>
                          <div>
                            <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Total Marks</p>
                            {isEditing ? (
                              <input className="w-full bg-white border border-gray-300 rounded-lg px-2 py-2 text-sm font-black text-blue-600 focus:ring-1 focus:ring-blue-500 outline-none" value={editData.neet_marks || ""} onChange={(e) => setEditData({...editData, neet_marks: e.target.value})} />
                            ) : <p className="text-sm font-black text-blue-600 font-mono">{studentData.neet_marks || "N/A"}</p>}
                          </div>
                          <div>
                            <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Category Rank</p>
                            {isEditing ? (
                              <input className="w-full bg-white border border-gray-300 rounded-lg px-2 py-2 text-sm font-bold text-gray-900 focus:ring-1 focus:ring-blue-500 outline-none" value={editData.neet_rank || ""} onChange={(e) => setEditData({...editData, neet_rank: e.target.value})} />
                            ) : <p className="text-sm font-bold text-gray-900">{studentData.neet_rank || "N/A"}</p>}
                          </div>
                       </div>
                    </div>

                    {/* Transfer Section */}
                    <div className="bg-gray-50/50 border border-gray-200 rounded-2xl p-6 relative group transition-all hover:border-blue-300">
                       <h4 className="text-xs font-bold text-gray-900 uppercase tracking-widest mb-6 flex items-center gap-2">
                         Transfer Student Info
                       </h4>
                       <div className="grid grid-cols-2 gap-x-6 gap-y-4 relative z-10">
                          <div>
                            <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Previous Program</p>
                            {isEditing ? (
                              <input className="w-full bg-white border border-gray-300 rounded-lg px-2 py-2 text-sm font-bold focus:ring-1 focus:ring-blue-500 outline-none" value={editData.transfer_program || ""} onChange={(e) => setEditData({...editData, transfer_program: e.target.value})} />
                            ) : <p className="text-sm font-bold text-gray-900">{studentData.transfer_program || "N/A"}</p>}
                          </div>
                          <div>
                            <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Year / Semester</p>
                            {isEditing ? (
                              <input className="w-full bg-white border border-gray-300 rounded-lg px-2 py-2 text-sm font-bold focus:ring-1 focus:ring-blue-500 outline-none" value={editData.transfer_year || ""} onChange={(e) => setEditData({...editData, transfer_year: e.target.value})} />
                            ) : <p className="text-sm font-bold text-gray-900">{studentData.transfer_year || "N/A"}</p>}
                          </div>
                          <div>
                            <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Current Grade</p>
                            {isEditing ? (
                              <input className="w-full bg-white border border-gray-300 rounded-lg px-2 py-2 text-sm font-black text-blue-600 focus:ring-1 focus:ring-blue-500 outline-none" value={editData.transfer_grade || ""} onChange={(e) => setEditData({...editData, transfer_grade: e.target.value})} />
                            ) : <p className="text-sm font-black text-blue-600 font-mono">{studentData.transfer_grade || "N/A"}</p>}
                          </div>
                          <div>
                            <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Current Country</p>
                            {isEditing ? (
                              <input className="w-full bg-white border border-gray-300 rounded-lg px-2 py-2 text-sm font-bold focus:ring-1 focus:ring-blue-500 outline-none" value={editData.transfer_country || ""} onChange={(e) => setEditData({...editData, transfer_country: e.target.value})} />
                            ) : <p className="text-sm font-bold text-gray-900">{studentData.transfer_country || "N/A"}</p>}
                          </div>
                       </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Test Scores */}
            <div id="testScores" ref={testScoresRef} className="scroll-mt-36 md:scroll-mt-40">
              <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
                <div className="bg-gray-50 px-4 sm:px-8 py-4 border-b border-gray-100">
                  <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <MessageSquare className="text-blue-600 w-5 h-5" /> Proficiency Test Scores <span className="text-gray-400 text-sm font-medium ml-1">(If Required)</span>
                  </h3>
                </div>
                <div className="p-4 sm:p-8">
                  <div className="space-y-8">
                    <div className="flex flex-wrap items-center gap-4">
                      {isEditing ? (
                        <>
                          <div className="flex-1 min-w-[200px]">
                            <EditableField
                              label="Exam Type"
                              value={editData.examType}
                              onChange={(val) => setEditData({ ...editData, examType: val })}
                              isEditing={true}
                              type="select"
                              options={["IELTS", "TOEFL", "PTE", "Duolingo", "Medium of Instruction", "None"]}
                            />
                          </div>
                          <div className="flex-1 min-w-[200px]">
                            <EditableField
                              label="Exam Date"
                              value={editData.examDate}
                              onChange={(val) => setEditData({ ...editData, examDate: val })}
                              isEditing={true}
                              type="date"
                              max={new Date().toISOString().split("T")[0]}
                            />
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="bg-indigo-600 text-white px-6 py-2 rounded-lg font-bold text-lg shadow-md">
                            {studentData.examType || "NONE"}
                          </div>
                          <div className="flex items-center gap-2 text-gray-500 text-sm">
                            <Calendar className="w-4 h-4" /> Exam Date: {studentData.examDate ? new Date(studentData.examDate).toLocaleDateString() : "N/A"}
                          </div>
                        </>
                      )}
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                      {[
                        { label: "Listening", key: "listeningScore" },
                        { label: "Reading", key: "readingScore" },
                        { label: "Writing", key: "writingScore" },
                        { label: "Speaking", key: "speakingScore" },
                      ].map((item, i) => (
                        <div key={i} className="bg-gray-50 border border-gray-100 rounded-2xl p-4 text-center hover:shadow-md transition-shadow">
                          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">{item.label}</div>
                          {isEditing ? (
                            <input
                              type="text"
                              className="w-full bg-white border border-blue-300 rounded-lg px-2 py-1 text-center text-xl font-black text-gray-800 focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                              value={editData[item.key] || ""}
                              onChange={(e) => handleScoreChange(item.key, e.target.value)}
                            />
                          ) : (
                            <div className="text-xl font-black text-gray-800">{studentData[item.key] || "-"}</div>
                          )}
                        </div>
                      ))}
                      <div className="col-span-2 bg-blue-600 rounded-2xl p-4 text-center shadow-lg shadow-blue-200">
                        <div className="text-[10px] font-bold text-blue-100 uppercase tracking-widest mb-1">Overall Band</div>
                        {isEditing ? (
                          <input
                            type="text"
                            className="w-full bg-white/20 border border-blue-400 rounded-lg px-2 py-1 text-center text-2xl font-black text-white placeholder-blue-200 focus:ring-2 focus:ring-white outline-none transition-all"
                            value={editData.overallScore || ""}
                            onChange={(e) => handleScoreChange('overallScore', e.target.value)}
                            placeholder="Overall Score"
                          />
                        ) : (
                          <div className="text-2xl font-black text-white">{studentData.overallScore || "-"}</div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Background Information */}
            <div id="backgroundInfo" ref={backgroundRef} className="scroll-mt-36 md:scroll-mt-40">
              <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
                <div className="bg-gray-50 px-4 sm:px-8 py-4 border-b border-gray-100">
                  <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <FileText className="text-blue-600 w-5 h-5" /> Background & Visa History
                  </h3>
                </div>
                <div className="p-4 sm:p-8 space-y-8">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="bg-gray-50 p-6 rounded-2xl border border-gray-100 flex flex-col h-full">
                      <h5 className="flex items-center gap-2 text-sm font-bold text-gray-900 mb-4">
                        <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div> Visa Refusal History
                      </h5>
                      {isEditing ? (
                        <select
                          className="w-full bg-white border border-blue-300 rounded-xl px-4 py-3 text-gray-900 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all h-[46px]"
                          value={editData.visaRefusal || ""}
                          onChange={(e) => setEditData({ ...editData, visaRefusal: e.target.value })}
                        >
                          <option value="">Select</option>
                          <option value="YES">Yes</option>
                          <option value="NO">No</option>
                        </select>
                      ) : (
                        <p className="text-gray-700 leading-relaxed min-h-[50px]">
                          {studentData.visaRefusal === 'YES' ? '✅ Yes' : studentData.visaRefusal === 'NO' ? '✅ No' : "No previous visa refusals reported."}
                        </p>
                      )}
                    </div>
                    <div className="bg-gray-50 p-6 rounded-2xl border border-gray-100 flex flex-col h-full">
                      <h5 className="flex items-center gap-2 text-sm font-bold text-gray-900 mb-4">
                        <div className="w-2 h-2 bg-blue-500 rounded-full"></div> Study Permit Details
                      </h5>
                      {isEditing ? (
                        <select
                          className="w-full bg-white border border-blue-300 rounded-xl px-4 py-3 text-gray-900 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all h-[46px]"
                          value={editData.studyPermit || ""}
                          onChange={(e) => setEditData({ ...editData, studyPermit: e.target.value })}
                        >
                          <option value="">Select</option>
                          <option value="YES">Yes</option>
                          <option value="NO">No</option>
                        </select>
                      ) : (
                        <p className="text-gray-700 leading-relaxed min-h-[50px]">
                          {studentData.studyPermit === 'YES' ? '✅ Yes' : studentData.studyPermit === 'NO' ? '✅ No' : "No previous study permits held."}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="bg-blue-50 border border-blue-100 p-6 rounded-2xl">
                    <h5 className="text-blue-900 font-bold mb-2">Additional Background Information</h5>
                    {isEditing ? (
                      <textarea
                        className="w-full bg-white border border-blue-300 rounded-xl px-4 py-3 text-gray-900 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all min-h-[100px]"
                        value={editData.backgroundDetails || ""}
                        onChange={(e) => setEditData({ ...editData, backgroundDetails: e.target.value })}
                        placeholder="Provide any additional background specifics..."
                      />
                    ) : (
                      <p className="text-blue-800 text-sm leading-relaxed">
                        {studentData.backgroundDetails || "No additional background specifics provided."}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Upload Documents (Parity with Agent Module) */}
            <div id="uploadDocs" ref={uploadRef} className="scroll-mt-36 md:scroll-mt-40">
              <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
                <div className="bg-gray-50 px-4 sm:px-8 py-4 border-b border-gray-100 flex items-center justify-between gap-3">
                  <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <FileText className="text-blue-600 w-5 h-5" /> Document Verification Vault
                  </h3>
                  {missingDocs.length > 0 && (
                    <span className="bg-amber-100 text-amber-700 text-[10px] font-black px-2 py-1 rounded-full border border-amber-200 uppercase tracking-tighter animate-pulse">
                      {missingDocs.length} Pending
                    </span>
                  )}
                </div>
                <div className="p-4 sm:p-8">
                  {/* Official Documents Status (Admission, Offer, Visa) */}
                  <div className="mb-10 pb-8 border-b border-gray-100">
                    <h4 className="text-gray-900 font-bold mb-6 flex items-center gap-2">
                      <Shield className="text-blue-600 w-5 h-5" /> Official Documents Status
                    </h4>

                    <div className="flex flex-col gap-8">
                      {/* 1. Admission Letter Index */}
                      <div className="space-y-4">
                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1 flex items-center gap-2">
                          <Shield className="w-3 h-3 text-blue-500" /> Admission Letters Index
                        </label>
                        
                        <div className="flex flex-col gap-4">
                          {studentData.applications && studentData.applications.length > 0 ? (
                            studentData.applications.map((app, idx) => {
                              const hasLetter = app.admissionLetter && app.admissionLetter.length > 0;
                              const letterPath = hasLetter ? app.admissionLetter[0].path : null;
                              
                              return (
                                <div key={app._id || idx} className="bg-gray-50 border border-gray-100 rounded-xl p-4 hover:border-blue-200 transition-all group max-w-xl">
                                  <div className="flex justify-between items-start mb-3">
                                    <div className="space-y-0.5">
                                      <div className="flex items-center gap-2">
                                        <span className="text-[10px] font-black bg-white border border-gray-200 text-gray-500 px-1.5 py-0.5 rounded leading-none">
                                          {app.applicationNo}
                                        </span>
                                        {hasLetter ? (
                                          <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100 uppercase tracking-tight">
                                            Issued
                                          </span>
                                        ) : (
                                          <span className="text-[9px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-100 uppercase tracking-tight">
                                            Pending
                                          </span>
                                        )}
                                      </div>
                                      <h6 className="text-[11px] font-bold text-gray-900 leading-tight line-clamp-1 mt-1">
                                        {app.programSnapshot?.programName}
                                      </h6>
                                      <p className="text-[9px] text-gray-400 font-medium truncate">
                                        {app.programSnapshot?.universityName}
                                      </p>
                                    </div>
                                    
                                    {hasLetter && isAdmin && (
                                      <div className="flex items-center gap-2">
                                        <a
                                          href={getFullUrl(letterPath)}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="p-1.5 bg-white border border-gray-100 text-blue-600 rounded-lg hover:bg-blue-600 hover:text-white transition-all shadow-sm"
                                          title="View Admission Letter"
                                        >
                                          <ExternalLink className="w-3.5 h-3.5" />
                                        </a>
                                        <button
                                          onClick={() => setDeleteLetterConfirm({ appId: app._id, letterRecordId: app.letterRecordId, appNo: app.applicationNo })}
                                          className="p-1.5 bg-white border border-red-100 text-red-500 rounded-lg hover:bg-red-500 hover:text-white transition-all shadow-sm"
                                          title="Delete Admission Letter"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                  
                                  {!hasLetter && isAdmin && (
                                    <div className="flex flex-col sm:flex-row gap-2 mt-auto">
                                      <button
                                        onClick={() => handleIssueLetter(app._id)}
                                        className="flex-1 py-1.5 bg-blue-600 text-white rounded-lg text-[9px] font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-blue-700 transition-all shadow-sm"
                                      >
                                        <Shield className="w-3 h-3" />
                                        Issue Letter
                                      </button>
                                      <button
                                        onClick={() => handleManualUploadTrigger(app._id)}
                                        className="flex-1 py-1.5 bg-white border border-blue-200 text-blue-600 rounded-lg text-[9px] font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-blue-50 transition-all"
                                      >
                                        <FileText className="w-3 h-3" />
                                        Upload Manually
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          ) : (
                            <div className="py-6 bg-gray-50/50 border border-dashed border-gray-200 rounded-xl flex flex-col items-center justify-center text-center">
                              <Shield className="w-8 h-8 text-gray-200 mb-2" />
                              <p className="text-xs font-bold text-gray-400 uppercase tracking-tighter">No Applications Found</p>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="border-t border-gray-100 pt-8">
                        <div className="space-y-6">
                        {/* 3. Visa Letter (Display Only) */}
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">
                            Visa Letter
                          </label>
                          <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 w-full max-w-xl flex items-center justify-between gap-3 min-h-[46px]">
                            {studentData.documents?.visa_letter ? (
                              <>
                                <span className="px-3 py-1 inline-flex text-xs leading-5 font-bold rounded-full border bg-blue-50 text-blue-700 border-blue-100">
                                  Uploaded
                                </span>
                                <a
                                  href={getFullUrl(typeof studentData.documents.visa_letter === 'object' ? studentData.documents.visa_letter.documentUrl : studentData.documents.visa_letter)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors"
                                >
                                  View <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              </>
                            ) : (
                              <span className="px-3 py-1 inline-flex text-xs leading-5 font-bold rounded-full border bg-gray-50 text-gray-500 border-gray-100 italic">
                                Pending
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <StudentDocumentUpload
                    student={{ ...studentData, id, _id: id }}
                    onUploadSuccess={fetchStudentData}
                    isAdmin={isAdmin && !forceReadOnly}
                    isStudent={isStudent && !forceReadOnly}
                    isCounsellor={isCounsellor && !forceReadOnly}
                    showManualAdmission={false}
                    showManualOffer={false}
                    showManualVisa={true}
                  />
                </div>
              </div>
            </div>
            {/* Applied Programs */}
            
          </div>
        </div>
      </div>

      {isEditing && (
        <div className="w-full px-6 mt-6">
          <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row gap-3 sm:justify-end">
            <button
              onClick={handleEditCancel}
              disabled={savingEdit}
              className="w-full sm:w-auto px-5 py-2.5 bg-gray-100 text-gray-700 text-sm font-bold rounded-xl border border-gray-200 hover:bg-gray-200"
            >
              Cancel
            </button>

            <button
              onClick={handleEditSave}
              disabled={savingEdit}
              className="w-full sm:w-auto px-5 py-2.5 bg-blue-600 text-white text-sm font-bold rounded-xl hover:bg-blue-700 flex items-center justify-center gap-2"
            >
              {savingEdit
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <Save className="w-4 h-4" />
              }
              Save Changes
            </button>
          </div>
        </div>
      )}
      <ProgramDetailsModal
        isOpen={!!selectedApp}
        onClose={() => setSelectedApp(null)}
        application={selectedApp}
      />

      {/* Logout Confirmation Dialog */}
      <AlertDialog open={logoutConfirm} onOpenChange={setLogoutConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Logout</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to log out of your account?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleLogout}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-500"
            >
              Logout
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <IssueAdmissionModal
        student={studentData}
        isOpen={isIssueModalOpen}
        onClose={() => {
          setIsIssueModalOpen(false);
          setIssueApplicationId("");
        }}
        initialApplicationId={issueApplicationId}
        onSuccess={fetchStudentData}
      />

      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
        accept=".pdf,.jpg,.jpeg,.png"
      />

      {/* Delete Admission Letter Confirmation */}
      <AlertDialog open={!!deleteLetterConfirm} onOpenChange={() => setDeleteLetterConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-red-600 flex items-center gap-2">
              <Trash2 className="w-5 h-5" /> Confirm Document Deletion
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete the admission letter for application <strong>{deleteLetterConfirm?.appNo}</strong>? This action cannot be undone and will remove the file from the system.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingLetter}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteAdmissionLetter}
              disabled={deletingLetter}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {deletingLetter ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Delete Permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default StudentDetails;
