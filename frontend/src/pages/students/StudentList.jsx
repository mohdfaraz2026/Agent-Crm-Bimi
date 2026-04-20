import React, { useState, useEffect } from 'react';
import { Search, X, Plus, Copy, Check, PlusCircle, Eye, Pencil, Trash2, AlertTriangle, Mail, Phone, MessageSquare, Smartphone, ExternalLink, RotateCcw, Users, Loader2, ChevronDown, ChevronUp, ChevronRight } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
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
import { setLoading, setStudents, setError } from '../../store/slices/studentSlice';
import { updateProfile } from '../../store/slices/authSlice';
import studentService from '../../services/studentService';
import authService from '../../services/authService';
import { useToast } from '../../components/ui/toast';
import { ROLES } from '../../utils/constants';

const sanitizeDigits = (value = '') => String(value || '').replace(/\D/g, '');

const normalizeCountryCode = (countryCode = '') => {
    const raw = String(countryCode || '').trim();
    if (!raw) return '';
    if (raw.startsWith('+')) return sanitizeDigits(raw);
    if (raw.startsWith('00')) return sanitizeDigits(raw.slice(2));
    return sanitizeDigits(raw);
};

const getStudentCountryCode = (student = {}) => {
    const candidates = [
        student?.countryCode,
        student?.country_code,
        student?.countrycode,
        student?.c_code,
        student?.phoneCountryCode,
        student?.phone_country_code,
        student?.dialCode,
        student?.dial_code,
        student?.countryDialCode,
        student?.country_dial_code,
    ];

    for (const candidate of candidates) {
        const normalized = normalizeCountryCode(candidate);
        if (normalized) return normalized;
    }

    return '';
};

const getStudentPhone = (student = {}) =>
    String(
        student?.phone ??
        student?.mobile ??
        student?.phoneNumber ??
        student?.phone_number ??
        ''
    ).trim();

const buildDisplayPhone = (student = {}) => {
    const phoneRaw = getStudentPhone(student);
    const phoneDigits = sanitizeDigits(phoneRaw);
    const ccDigits = getStudentCountryCode(student);

    if (!phoneRaw && !phoneDigits) return 'N/A';
    if (!ccDigits) {
        if (phoneRaw.startsWith('+')) return `+${phoneDigits}`;
        if (phoneRaw.startsWith('00')) return `+${sanitizeDigits(phoneRaw.slice(2))}`;
        if (phoneDigits.length > 10) return `+${phoneDigits}`;
        return phoneRaw || phoneDigits;
    }

    let localNumber = phoneRaw || phoneDigits;
    if (phoneDigits && phoneDigits.startsWith(ccDigits) && phoneDigits.length > ccDigits.length + 5) {
        const strippedLocal = phoneDigits.slice(ccDigits.length);
        if (strippedLocal) localNumber = strippedLocal;
    }

    return `+${ccDigits}${localNumber ? ` ${localNumber}` : ''}`.trim();
};

const buildInternationalPhone = (countryCode, phone) => {
    const rawPhone = String(phone || '').trim();
    if (!rawPhone) return '';

    const cc = normalizeCountryCode(countryCode);
    const allDigits = sanitizeDigits(rawPhone);
    if (!allDigits) return '';

    if (cc) {
        let local = allDigits.replace(/^0+/, '');
        if (local.startsWith(cc) && local.length > cc.length + 5) {
            local = local.slice(cc.length);
        }
        return local ? `+${cc}${local}` : '';
    }

    if (rawPhone.startsWith('+')) return `+${allDigits}`;
    if (rawPhone.startsWith('00')) return `+${sanitizeDigits(rawPhone.slice(2))}`;
    if (allDigits.length > 10) return `+${allDigits}`;
    return '';
};

const buildStudentContactLinks = (student = {}) => {
    const email = String(student?.email || '').trim();
    const phoneRaw = getStudentPhone(student);
    const phoneDigits = sanitizeDigits(phoneRaw);
    const ccDigits = getStudentCountryCode(student);
    const intlPhone = buildInternationalPhone(ccDigits, phoneRaw);
    const whatsappPhone = intlPhone ? intlPhone.replace('+', '') : '';
    const displayPhone = buildDisplayPhone(student);

    const studentName = String(
        `${student?.firstName || ''} ${student?.lastName || ''}`.trim() ||
        student?.name ||
        ''
    ).trim() || 'Student';
    const whatsappText = encodeURIComponent(`Hello ${studentName},`);

    return {
        displayPhone: displayPhone || 'N/A',
        email: email || 'N/A',
        hasPhone: Boolean(phoneDigits || intlPhone),
        hasEmail: Boolean(email),
        telHref: intlPhone ? `tel:${intlPhone}` : (phoneDigits ? `tel:${phoneDigits}` : ''),
        whatsappHref: whatsappPhone ? `https://api.whatsapp.com/send?phone=${whatsappPhone}&text=${whatsappText}` : '',
        mailHref: email ? `mailto:${email}` : '',
    };
};

const getAdmissionLetterPath = (student) => {
    const docs = student.documents;
    if (!docs) return null;

    const admissionLetter = typeof docs.get === 'function'
        ? (docs.get('admission_letter') || docs.get('admissionLetter') || docs.get('Admission Letter'))
        : (docs['admission_letter'] || docs['admissionLetter'] || docs['Admission Letter']);

    if (!admissionLetter) return null;

    return typeof admissionLetter === 'string'
        ? admissionLetter
        : (
            admissionLetter.path ||
            admissionLetter.filePath ||
            admissionLetter.url ||
            admissionLetter.documentUrl ||
            admissionLetter.location ||
            null
        );
};

const getFullUrl = (url) => {
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url;
    const baseUrl = (import.meta.env.VITE_API_URL || '').replace('/api', '');
    return `${baseUrl}/${url}`;
};

const StudentList = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const dispatch = useDispatch();
    const toast = useToast();
    const { user } = useSelector((state) => state.auth);
    const { students, loading, error } = useSelector((state) => state.student);
    const queryParams = new URLSearchParams(location.search);
    const mine = queryParams.get('mine');
    const isTrashView = location.pathname.includes('/students/trash');
    const isFrontendMultipleUniversityEnabled =
        String(import.meta.env.VITE_MULTIPLE_UNIVERSITY || "")
            .trim()
            .toLowerCase() === "true";
    const [isBackendMultipleUniversityEnabled, setIsBackendMultipleUniversityEnabled] = useState(true);

    const [searchTerm, setSearchTerm] = useState('');
    const [filterRole, setFilterRole] = useState('All');
    const [filterStatus, setFilterStatus] = useState('All');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [filterCountry, setFilterCountry] = useState('All');
    const [filterState, setFilterState] = useState('All');
    const [filterCity, setFilterCity] = useState('All');
    const [filterVisaLetter, setFilterVisaLetter] = useState('All');
    const [filterOfferLetter, setFilterOfferLetter] = useState('All');
    const [filterAdmissionLetter, setFilterAdmissionLetter] = useState('All');
    const [locations, setLocations] = useState({ countries: [], states: [], cities: [] });
    const [locationsLoading, setLocationsLoading] = useState(false);
    const [showAddModal, setShowAddModal] = useState(false);
    const [showLinkDialog, setShowLinkDialog] = useState(false);
    const [generatedLink, setGeneratedLink] = useState('');
    const [linkCopied, setLinkCopied] = useState(false);
    const [contactAction, setContactAction] = useState(null); // { type: 'phone' | 'email', student: Object }
    const [deleteConfirm, setDeleteConfirm] = useState(null);
    const [deleteError, setDeleteError] = useState(null);
    const [restoreConfirm, setRestoreConfirm] = useState(null);
    const [permanentDeleteConfirm, setPermanentDeleteConfirm] = useState(null);
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 25,
        totalItems: 0,
        totalPages: 0,
    });
    const [expandedRows, setExpandedRows] = useState(new Set());

    // Fetch students on component mount or when pagination/location changes
    useEffect(() => {
        fetchStudentsData();
    }, [pagination.page, pagination.limit, location.search, isTrashView]);

    // Auto-close delete error after 3 seconds
    useEffect(() => {
        if (deleteError) {
            const timer = setTimeout(() => {
                setDeleteError(null);
            }, 3000);
            return () => clearTimeout(timer);
        }
    }, [deleteError]);

    // Fetch unique locations for filters
    useEffect(() => {
        const fetchLocations = async () => {
            try {
                setLocationsLoading(true);
                const res = await studentService.getUniqueLocations({
                    country: filterCountry !== 'All' ? filterCountry : undefined,
                    state: filterState !== 'All' ? filterState : undefined,
                    city: filterCity !== 'All' ? filterCity : undefined,
                    onlyDeleted: isTrashView
                });
                if (res.success) {
                    setLocations(res.data);
                }
            } catch (error) {
                console.error('Error fetching locations:', error);
            } finally {
                setLocationsLoading(false);
            }
        };
        fetchLocations();
    }, [filterCountry, filterState, filterCity, isTrashView]);

    const fetchStudentsData = async () => {
        try {
            dispatch(setLoading(true));

            const response = await (isTrashView ? studentService.getTrashStudents : studentService.getStudents)({
                page: pagination.page,
                limit: pagination.limit,
                search: searchTerm,
                role: filterRole,
                status: filterStatus,
                startDate,
                endDate,
                country: filterCountry !== 'All' ? filterCountry : undefined,
                state: filterState !== 'All' ? filterState : undefined,
                city: filterCity !== 'All' ? filterCity : undefined,
                visaLetterStatus: filterVisaLetter !== 'All' ? filterVisaLetter : undefined,
                offerLetterStatus: filterOfferLetter !== 'All' ? filterOfferLetter : undefined,
                admissionLetterStatus: filterAdmissionLetter !== 'All' ? filterAdmissionLetter : undefined,
                mine: mine || undefined
            });

            if (typeof response?.featureFlags?.multipleUniversity === 'boolean') {
                setIsBackendMultipleUniversityEnabled(response.featureFlags.multipleUniversity);
            }

            dispatch(setStudents({
                students: response.data || [],
                pagination: {
                    page: response.pagination?.page || 1,
                    limit: response.pagination?.limit || 25,
                    total: response.pagination?.totalItems || response.pagination?.total || 0
                }
            }));

            setPagination({
                page: response.pagination?.page || 1,
                limit: response.pagination?.limit || 25,
                totalItems: response.pagination?.totalItems || response.pagination?.total || 0,
                totalPages: response.pagination?.pages || response.pagination?.totalPages || 0,
            });
        } catch (err) {
            console.error('Error fetching students:', err);
            dispatch(setError(err.response?.data?.message || 'Failed to fetch students'));
        }
    };


    // Search and filtering is now handled server-side for performance
    const filteredStudents = students;
    const contactLinks = buildStudentContactLinks(contactAction?.student);
    const isMultipleUniversityEnabled = isFrontendMultipleUniversityEnabled || isBackendMultipleUniversityEnabled;
    const shouldShowSuperAdminRoleOption = isMultipleUniversityEnabled;

    useEffect(() => {
        if (!shouldShowSuperAdminRoleOption && filterRole === 'Super Admin') {
            setFilterRole('All');
        }
    }, [filterRole, shouldShowSuperAdminRoleOption]);

    const handleApplyFilters = () => {
        setPagination(prev => ({ ...prev, page: 1 }));
        fetchStudentsData();
    };

    const handlePageChange = (newPage) => {
        setPagination(prev => ({ ...prev, page: newPage }));
    };

    const handleLimitChange = (newLimit) => {
        setPagination(prev => ({ ...prev, limit: parseInt(newLimit), page: 1 }));
    };

    const toggleRow = (rowId) => {
        setExpandedRows((prev) => {
            const next = new Set(prev);
            if (next.has(rowId)) {
                next.delete(rowId);
            } else {
                next.add(rowId);
            }
            return next;
        });
    };

    const clearFilters = () => {
        setSearchTerm('');
        setFilterRole('All');
        setFilterStatus('All');
        setStartDate('');
        setEndDate('');
        setFilterCountry('All');
        setFilterState('All');
        setFilterCity('All');
        setFilterVisaLetter('All');
        setFilterOfferLetter('All');
        setFilterAdmissionLetter('All');
        setPagination(prev => ({ ...prev, page: 1 }));
        // Using a slight delay to ensure state updates before fetch, or pass values directly
        setTimeout(() => fetchStudentsData(), 0);
    };

    const handleShareLink = async () => {
        let referralCode = user?.uniqueId;

        // Auto-fetch uniqueId for legacy sessions that haven't re-logged in
        if (!referralCode) {
            try {
                const refreshed = await authService.getCurrentUser();
                if (refreshed?.user?.uniqueId) {
                    referralCode = refreshed.user.uniqueId;
                    dispatch(updateProfile(refreshed.user));
                }
            } catch (err) {
                console.error("Failed to fetch fresh user data", err);
            }
        }

        if (!referralCode) {
            toast.error("Account uniqueId not found. Please log out and log back in.");
            return;
        }

        const baseUrl = window.location.origin;
        const registrationUrl = `${baseUrl}/student-registration?ref=${referralCode}`;

        setGeneratedLink(registrationUrl);
        setShowAddModal(false);
        setShowLinkDialog(true);
        setLinkCopied(false);
    };

    const handleCopyLink = async () => {
        if (!generatedLink) {
            toast.error('No registration link found to copy');
            return;
        }

        const isMobileDevice = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

        const legacyCopy = (text) => {
            const input = document.createElement('input');
            input.value = text;
            input.setAttribute('readonly', '');
            input.style.position = 'fixed';
            input.style.top = '0';
            input.style.left = '-9999px';
            input.style.opacity = '0';
            document.body.appendChild(input);
            input.focus();
            input.select();
            input.setSelectionRange(0, input.value.length);

            let copied = false;
            try {
                copied = document.execCommand('copy');
            } catch {
                copied = false;
            }

            document.body.removeChild(input);
            return copied;
        };

        try {
            if (isMobileDevice) {
                const copied = legacyCopy(generatedLink);
                if (copied) {
                    setLinkCopied(true);
                    toast.success('Registration link copied!');
                    setShowLinkDialog(false);
                    setTimeout(() => setLinkCopied(false), 2000);
                    return;
                }
            }

            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(generatedLink);
            } else {
                throw new Error('Clipboard API unavailable');
            }
            setLinkCopied(true);
            toast.success('Registration link copied!');
            setShowLinkDialog(false);
            setTimeout(() => setLinkCopied(false), 2000);
        } catch (err) {
            try {
                const copied = legacyCopy(generatedLink);

                if (copied) {
                    setLinkCopied(true);
                    toast.success('Registration link copied!');
                    setShowLinkDialog(false);
                    setTimeout(() => setLinkCopied(false), 2000);
                } else {
                    throw new Error('Fallback copy failed');
                }
            } catch (fallbackErr) {
                console.error('Failed to copy:', err, fallbackErr);
                if (navigator.share) {
                    try {
                        await navigator.share({
                            title: 'Student Registration Link',
                            text: 'Use this link to register:',
                            url: generatedLink,
                        });
                        toast.success('Share sheet opened. You can copy the link from there.');
                        return;
                    } catch (shareErr) {
                        console.error('Share API failed:', shareErr);
                    }
                }
                window.prompt('Copy this registration link:', generatedLink);
                toast.info('Clipboard blocked on this device. Long-press the link box to copy.');
            }
        }
    };

    const handleCreateManually = () => {
        setShowAddModal(false);
        navigate('/students/create');
    };

    const handleDelete = async () => {
        if (!deleteConfirm) return;

        try {
            await studentService.deleteStudent(deleteConfirm._id);
            toast.success(`Student deleted successfully`);
            setDeleteConfirm(null);
            fetchStudentsData();
        } catch (err) {
            const errorMessage = err.response?.data?.message || 'Failed to delete student';
            setDeleteConfirm(null);
            setDeleteError(errorMessage);
            toast.error(errorMessage);
        }
    };

    const handleRestore = async () => {
        if (!restoreConfirm) return;
        try {
            await studentService.restoreStudent(restoreConfirm._id);
            toast.success('Student restored successfully');
            setRestoreConfirm(null);
            fetchStudentsData();
        } catch (err) {
            const errorMessage = err.response?.data?.message || 'Failed to restore student';
            toast.error(errorMessage);
        }
    };

    const handlePermanentDelete = async () => {
        if (!permanentDeleteConfirm) return;
        try {
            await studentService.permanentlyDeleteStudent(permanentDeleteConfirm._id);
            toast.success('Student permanently deleted successfully');
            setPermanentDeleteConfirm(null);
            fetchStudentsData();
        } catch (err) {
            const errorMessage = err.response?.data?.message || 'Failed to permanently delete student';
            toast.error(errorMessage);
        }
    };

    return (
        <div className="p-6">
            {/* Header */}
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    ...(isTrashView
                        ? [{ label: 'All Students', link: '/students' }, { label: 'Trash' }]
                        : [{ label: mine === 'true' ? 'My Students' : 'All Students' }])
                ]}
            />

            <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-6">
                <div className="mb-0">
                    <h1 className="text-2xl font-bold text-gray-900">
                        {isTrashView ? 'Student Trash' : (mine === 'true' ? 'My Students' : 'All Students')}
                    </h1>
                    <p className="text-gray-600 mt-1">
                        {isTrashView
                            ? 'Restore or permanently delete removed students.'
                            : mine === 'true'
                            ? 'Manage students you have added or who are referred by you'
                            : 'Manage all students in the system'}
                    </p>
                </div>
                {!isTrashView && (
                    <button
                        className="flex w-full md:w-auto items-center justify-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl transition duration-200 cursor-pointer shadow-lg shadow-blue-100"
                        onClick={() => setShowAddModal(true)}
                    >
                        <Plus size={18} />
                        <span>Add Student</span>
                    </button>
                )}
            </div>

            {/* Filters Section */}
            <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm mb-6">
                <div className="flex flex-col gap-4">
                    {/* Top Row: 3 filters max */}
                    {/* Row 1: 4 filters */}
                    {/* Row 1: Search, Status, Role, Country */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
                        {/* Search Bar */}
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" size={18} />
                            <input
                                type="text"
                                placeholder="Search by name, email, id, phone..."
                                className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>

                        {/* Status Filter */}
                        <div className="relative">
                            <select
                                value={filterStatus}
                                onChange={(e) => setFilterStatus(e.target.value)}
                                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm cursor-pointer appearance-none"
                            >
                                <option value="All">App Status: All</option>
                                <option value="Applied">Status: Applied</option>
                                <option value="Not Applied">Status: Not Applied</option>
                            </select>
                            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                            </div>
                        </div>

                        {/* Referrer Role Filter */}
                        {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN) && (
                            <div className="relative">
                                <select
                                    value={filterRole}
                                    onChange={(e) => setFilterRole(e.target.value)}
                                    className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm cursor-pointer appearance-none"
                                >
                                    <option value="All">Referrer Role: All</option>
                                    <option value="Agent">Role: Agents</option>
                                    <option value="Counsellor">Role: Counsellors</option>
                                    <option value="Admin">Role: Admins</option>
                                    {shouldShowSuperAdminRoleOption && (
                                        <option value="Super Admin">Role: Super Admins</option>
                                    )}
                                </select>
                                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                                </div>
                            </div>
                        )}

                        {/* Country Filter */}
                        <div className="relative">
                            <select
                                value={filterCountry}
                                onChange={(e) => {
                                    setFilterCountry(e.target.value);
                                    setFilterState('All');
                                    setFilterCity('All');
                                }}
                                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm cursor-pointer appearance-none"
                            >
                                <option value="All">Country: All</option>
                                {locations.countries.map(c => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
                            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                {locationsLoading ? (
                                    <Loader2 size={14} className="animate-spin" />
                                ) : (
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Row 2: State, City, Visa, Offer */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center mt-4">
                        {/* State Filter */}
                        <div className="relative">
                            <select
                                value={filterState}
                                onChange={(e) => {
                                    setFilterState(e.target.value);
                                    setFilterCity('All');
                                }}
                                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm cursor-pointer appearance-none"
                            >
                                <option value="All">State: All</option>
                                {locations.states.map(s => (
                                    <option key={s} value={s}>{s}</option>
                                ))}
                            </select>
                            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                            </div>
                        </div>

                        {/* City Filter */}
                        <div className="relative">
                            <select
                                value={filterCity}
                                onChange={(e) => setFilterCity(e.target.value)}
                                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm cursor-pointer appearance-none"
                            >
                                <option value="All">City: All</option>
                                {locations.cities.map(c => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
                            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                            </div>
                        </div>

                        {/* Visa Letter Filter */}
                        <div className="relative">
                            <select
                                value={filterVisaLetter}
                                onChange={(e) => setFilterVisaLetter(e.target.value)}
                                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm cursor-pointer appearance-none"
                            >
                                <option value="All">Visa Letter: All</option>
                                <option value="Issued">Visa: Issued</option>
                                <option value="Not Issued">Visa: Not Issued</option>
                            </select>
                            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                            </div>
                        </div>

                        {/* Offer Letter Filter */}
                        <div className="relative">
                            <select
                                value={filterOfferLetter}
                                onChange={(e) => setFilterOfferLetter(e.target.value)}
                                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm cursor-pointer appearance-none"
                            >
                                <option value="All">Offer Letter: All</option>
                                <option value="Issued">Offer: Issued</option>
                                <option value="Not Issued">Offer: Not Issued</option>
                            </select>
                            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                            </div>
                        </div>
                    </div>

                    {/* Row 3: Admission, From, To */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center mt-4">
                        {/* Admission Letter Filter */}
                        <div className="relative">
                            <select
                                value={filterAdmissionLetter}
                                onChange={(e) => setFilterAdmissionLetter(e.target.value)}
                                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm cursor-pointer appearance-none"
                            >
                                <option value="All">Admission Letter: All</option>
                                <option value="Issued">Admission: Issued</option>
                                <option value="Not Issued">Admission: Not Issued</option>
                            </select>
                            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                            </div>
                        </div>

                        {/* From Date */}
                        <div className="relative">
                            <input
                                type="date"
                                placeholder="From Date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm text-gray-500"
                            />
                        </div>

                        {/* To Date */}
                        <div className="relative">
                            <input
                                type="date"
                                placeholder="To Date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm text-gray-500"
                            />
                        </div>
                    </div>

                    {/* Row 3: Buttons */}
                    <div className="flex justify-end gap-3 mt-2">
                        <button
                            onClick={handleApplyFilters}
                            className="px-8 py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all text-sm shadow-lg shadow-blue-100 flex items-center gap-2 cursor-pointer"
                        >
                            <Search size={16} />
                            Search Students
                        </button>
                        <button
                            onClick={() => {
                                clearFilters();
                                setPagination(prev => ({ ...prev, page: 1 }));
                            }}
                            className="px-8 py-2.5 border border-gray-300 text-gray-700 rounded-xl font-bold hover:bg-gray-50 transition-all text-sm cursor-pointer bg-white"
                        >
                            Reset
                        </button>
                    </div>
                </div>

                {/* Filter Summary Badge */}
                {(filterRole !== 'All' || filterStatus !== 'All' || startDate || endDate || searchTerm || filterCountry !== 'All' || filterState !== 'All' || filterCity !== 'All' || filterVisaLetter !== 'All' || filterOfferLetter !== 'All' || filterAdmissionLetter !== 'All') && (
                    <div className="mt-6 flex items-center gap-2">
                        <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Active:</span>
                        <div className="flex flex-wrap gap-2">
                            {searchTerm && <span className="px-3 py-1 bg-indigo-50 text-indigo-600 rounded-full text-[10px] font-bold uppercase tracking-tight">Search: {searchTerm}</span>}
                            {filterStatus !== 'All' && <span className="px-3 py-1 bg-purple-50 text-purple-600 rounded-full text-[10px] font-bold uppercase tracking-tight">Status: {filterStatus}</span>}
                            {filterRole !== 'All' && <span className="px-3 py-1 bg-blue-50 text-blue-600 rounded-full text-[10px] font-bold uppercase tracking-tight">Role: {filterRole}</span>}
                            {filterCountry !== 'All' && <span className="px-3 py-1 bg-amber-50 text-amber-600 rounded-full text-[10px] font-bold uppercase tracking-tight">Country: {filterCountry}</span>}
                            {filterState !== 'All' && <span className="px-3 py-1 bg-orange-50 text-orange-600 rounded-full text-[10px] font-bold uppercase tracking-tight">State: {filterState}</span>}
                            {filterCity !== 'All' && <span className="px-3 py-1 bg-emerald-50 text-emerald-600 rounded-full text-[10px] font-bold uppercase tracking-tight">City: {filterCity}</span>}
                            {filterVisaLetter !== 'All' && <span className="px-3 py-1 bg-sky-50 text-sky-600 rounded-full text-[10px] font-bold uppercase tracking-tight">Visa: {filterVisaLetter}</span>}
                            {filterOfferLetter !== 'All' && <span className="px-3 py-1 bg-teal-50 text-teal-600 rounded-full text-[10px] font-bold uppercase tracking-tight">Offer: {filterOfferLetter}</span>}
                            {filterAdmissionLetter !== 'All' && <span className="px-3 py-1 bg-rose-50 text-rose-600 rounded-full text-[10px] font-bold uppercase tracking-tight">Admission: {filterAdmissionLetter}</span>}
                            {startDate && <span className="px-3 py-1 bg-green-50 text-green-600 rounded-full text-[10px] font-bold uppercase tracking-tight">From: {startDate}</span>}
                            {endDate && <span className="px-3 py-1 bg-green-50 text-green-600 rounded-full text-[10px] font-bold uppercase tracking-tight">To: {endDate}</span>}
                        </div>
                    </div>
                )}
            </div>

            {/* Add Student Dialog */}
            <AlertDialog open={showAddModal} onOpenChange={setShowAddModal}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Add New Student</AlertDialogTitle>
                        <AlertDialogDescription>
                            Choose how you would like to add a new student to the system.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleShareLink}
                            className="bg-indigo-600 hover:bg-indigo-700"
                        >
                            Share Link
                        </AlertDialogAction>
                        <AlertDialogAction
                            onClick={handleCreateManually}
                            className="bg-green-600 hover:bg-green-700 cursor-pointer"
                        >
                            Create Manually
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Share Link Dialog */}
            <AlertDialog open={showLinkDialog} onOpenChange={setShowLinkDialog}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Student Registration Link</AlertDialogTitle>
                        <AlertDialogDescription>
                            Share this linkwith the student to register. Their registration will be automatically tracked to your account.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="my-4 p-4 bg-gray-100 rounded-lg border border-gray-300">
                        <textarea
                            readOnly
                            value={generatedLink}
                            onFocus={(e) => e.target.select()}
                            onClick={(e) => e.target.select()}
                            className="w-full text-sm text-gray-700 font-mono bg-transparent resize-none outline-none min-h-[72px]"
                        />
                    </div>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => setShowLinkDialog(false)}>Close</AlertDialogCancel>
                        <button
                            type="button"
                            onClick={handleCopyLink}
                            className="inline-flex h-10 items-center justify-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 transition-colors"
                        >
                            {linkCopied ? (
                                <>
                                    <Check size={18} />
                                    Copied!
                                </>
                            ) : (
                                <>
                                    <Copy size={18} />
                                    Copy Link
                                </>
                            )}
                        </button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>


            {/* Loading State */}
            {
                loading && (
                    <div className="bg-white rounded-2xl shadow-md p-8 text-center">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto"></div>
                        <p className="text-gray-600 mt-4">Loading students...</p>
                    </div>
                )
            }

            {/* Error State */}
            {
                error && !loading && (
                    <div className="bg-red-50 border border-red-200 rounded-2xl p-6 mb-6">
                        <p className="text-red-700 font-medium">Error: {error}</p>
                        <button
                            onClick={fetchStudentsData}
                            className="mt-3 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 cursor-pointer"
                        >
                            Retry
                        </button>
                    </div>
                )
            }



            {/* Students Table or Empty State */}
            {
                !loading && !error && (filteredStudents.length > 0 ? (
                    <div className="bg-white rounded-lg shadow overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-4 py-3 text-center w-10"></th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">S.No.</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Visa Letter</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Offer Letter</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Admission Letter</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                    {filteredStudents.map((student, index) => {
                                        const rowContactLinks = buildStudentContactLinks(student);
                                        const admissionLetterPath = getAdmissionLetterPath(student);
                                        const rowId = student._id || student.id;
                                        return (
                                        <React.Fragment key={rowId}>
                                            <tr className={`hover:bg-gray-50 transition-colors ${expandedRows.has(rowId) ? 'bg-blue-50/20' : ''}`}>
                                                <td className="px-4 py-4 text-center">
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleRow(rowId)}
                                                        className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 hover:text-blue-600 transition-all cursor-pointer"
                                                        aria-label={expandedRows.has(rowId) ? 'Collapse row' : 'Expand row'}
                                                    >
                                                        {expandedRows.has(rowId) ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                                                    </button>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    #{(pagination.page - 1) * pagination.limit + index + 1}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div className="text-sm font-medium text-gray-900">
                                                        {student.firstName && student.lastName
                                                            ? `${student.firstName} ${student.lastName}`
                                                            : student.name || 'N/A'}
                                                    </div>
                                                    {student.uniqueId && (
                                                        <Link
                                                            to={`/students/${rowId}`}
                                                            className="text-xs font-semibold text-indigo-600 mt-1 hover:text-indigo-900 hover:underline cursor-pointer inline-block"
                                                        >
                                                            ID: {student.uniqueId}
                                                        </Link>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div
                                                        className="flex items-center gap-1.5 text-sm text-gray-900 hover:text-blue-600 cursor-pointer transition-colors"
                                                        onClick={() => setContactAction({ type: 'email', student })}
                                                    >
                                                        <Mail size={14} className="text-gray-400" />
                                                        <span>{rowContactLinks.email}</span>
                                                    </div>
                                                    <div
                                                        className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-blue-600 cursor-pointer transition-colors"
                                                        onClick={() => setContactAction({ type: 'phone', student })}
                                                    >
                                                        <Phone size={14} className="text-gray-400" />
                                                        <span>{rowContactLinks.displayPhone}</span>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div className="flex items-center gap-1.5">
                                                        <span
                                                            className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${student.hasVisaLetter
                                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                                : 'bg-slate-50 text-slate-600 border-slate-200'
                                                                }`}
                                                        >
                                                            {student.hasVisaLetter ? 'Issued' : 'Not Issued'}
                                                        </span>
                                                        {student.hasVisaLetter && student.visaLetterPath && (
                                                            <a
                                                                href={getFullUrl(student.visaLetterPath)}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center justify-center w-6 h-6 rounded-md text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 transition-colors"
                                                                title="View Visa Letter"
                                                            >
                                                                <ExternalLink size={13} />
                                                            </a>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div className="flex items-center gap-1.5">
                                                        <span
                                                            className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${student.hasOfferLetter
                                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                                : 'bg-slate-50 text-slate-600 border-slate-200'
                                                                }`}
                                                        >
                                                            {student.hasOfferLetter ? 'Issued' : 'Not Issued'}
                                                        </span>
                                                        {student.hasOfferLetter && student.offerLetterPath && (
                                                            <a
                                                                href={getFullUrl(student.offerLetterPath)}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center justify-center w-6 h-6 rounded-md text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 transition-colors"
                                                                title="View Offer Letter"
                                                            >
                                                                <ExternalLink size={13} />
                                                            </a>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div className="flex items-center gap-1.5">
                                                        <span
                                                            className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${admissionLetterPath
                                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                                : 'bg-slate-50 text-slate-600 border-slate-200'
                                                                }`}
                                                        >
                                                            {admissionLetterPath ? 'Issued' : 'Not Issued'}
                                                        </span>
                                                        {admissionLetterPath && (
                                                            <a
                                                                href={getFullUrl(admissionLetterPath)}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center justify-center w-6 h-6 rounded-md text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 transition-colors"
                                                                title="View Admission Letter"
                                                            >
                                                                <ExternalLink size={13} />
                                                            </a>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                            {expandedRows.has(rowId) && (
                                                <tr className="bg-slate-50/60 border-t border-slate-100">
                                                    <td colSpan="7" className="px-4 sm:px-6 py-5">
                                                        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
                                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                                                {/* Column 1: Core Details */}
                                                                <div className="flex flex-col gap-3">
                                                                    <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                                                                        <div className="mb-2">
                                                                            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Nationality</p>
                                                                            <p className="text-sm font-semibold text-gray-800">{student.nationality || 'N/A'}</p>
                                                                        </div>
                                                                    </div>
                                                                    <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                                                                        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Registered On</p>
                                                                        <p className="text-sm font-semibold text-gray-800">{student.createdAt ? new Date(student.createdAt).toLocaleDateString() : 'N/A'}</p>
                                                                    </div>
                                                                </div>

                                                                {/* Column 2: Partner / Applications */}
                                                                <div className="flex flex-col gap-3">
                                                                    {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN) && (
                                                                        <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 h-full">
                                                                            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Recruitment Partner</p>
                                                                            <div className="flex flex-col">
                                                                                {(() => {
                                                                                    const isAgentStaff = student.referredByRole === 'Agent Staff';
                                                                                    const agentName = student.agentId ? (`${student.agentId.firstName || ''} ${student.agentId.lastName || ''}`.trim() || student.agentId.companyName) : '';
                                                                                    
                                                                                    const displayPhone = (student.referrerPhone && student.referrerPhone !== 'N/A') 
                                                                                        ? student.referrerPhone 
                                                                                        : (student.agentId?.phone && student.agentId?.phone !== 'N/A') 
                                                                                            ? student.agentId.phone 
                                                                                            : 'N/A';

                                                                                    return (
                                                                                        <div className="flex flex-col space-y-2.5">
                                                                                            <div>
                                                                                                <p className="text-[10px] text-gray-400 font-extrabold uppercase tracking-widest mb-1">
                                                                                                    {isAgentStaff ? 'Team Member' : (student.referredByRole === 'Agent' ? 'Agent Partner' : 'Recruitment Source')}
                                                                                                </p>
                                                                                                <div className="flex flex-col">
                                                                                                    <span className="text-[13px] font-bold text-gray-900 leading-tight">
                                                                                                        {student.referredByName || 'N/A'}
                                                                                                        {isAgentStaff && agentName && (
                                                                                                            <span className="ml-1 text-[11px] font-medium text-indigo-500">
                                                                                                                (Agent: {agentName})
                                                                                                            </span>
                                                                                                        )}
                                                                                                    </span>
                                                                                                    {student.referrerUniqueId && student.referrerUniqueId !== 'N/A' && (
                                                                                                        <span className="text-[11px] font-bold text-indigo-600/80 mt-0.5">
                                                                                                            ID: {student.referrerUniqueId}
                                                                                                        </span>
                                                                                                    )}
                                                                                                </div>
                                                                                            </div>

                                                                                            <div className="flex flex-col gap-1.5">
                                                                                                {student.referrerEmail && student.referrerEmail !== 'N/A' && (
                                                                                                    <div className="flex items-center gap-2 text-gray-600">
                                                                                                        <Mail size={12} className="text-gray-400 shrink-0" />
                                                                                                        <span className="text-xs font-medium truncate">{student.referrerEmail}</span>
                                                                                                    </div>
                                                                                                )}
                                                                                                {displayPhone && displayPhone !== 'N/A' && (
                                                                                                    <div className="flex items-center gap-2 text-gray-600">
                                                                                                        <Phone size={12} className="text-gray-400 shrink-0" />
                                                                                                        <span className="text-xs font-medium">{displayPhone}</span>
                                                                                                    </div>
                                                                                                )}
                                                                                            </div>

                                                                                            {student.agentId && (
                                                                                                <Link 
                                                                                                    to={`/agents/view/${student.agentId._id || student.agentId.id}`}
                                                                                                    className="pt-2 mt-1 border-t border-slate-100 text-[10px] font-bold text-indigo-500 hover:text-indigo-600 uppercase tracking-tighter transition-colors flex items-center justify-between group"
                                                                                                >
                                                                                                    View Agent Profile
                                                                                                    <ChevronRight size={10} className="group-hover:translate-x-0.5 transition-transform" />
                                                                                                </Link>
                                                                                            )}
                                                                                        </div>
                                                                                    );
                                                                                })()}
                                                                            </div>
                                                                        </div>
                                                                    )}

                                                                    {user?.role === ROLES.AGENT && (
                                                                        <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 h-full">
                                                                            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Added By</p>
                                                                            {student.addedByName === 'Self' || student.addedByName === 'Direct/Public' ? (
                                                                                <span className={`inline-block text-sm font-semibold px-2.5 py-1 rounded-full ${student.addedByName === 'Direct/Public' ? 'bg-gray-100 text-gray-600' : 'bg-green-50 text-green-600'}`}>
                                                                                    {student.addedByName}
                                                                                </span>
                                                                            ) : (
                                                                                <div className="flex flex-col gap-0.5">
                                                                                    <span className="text-xs font-bold text-blue-600 font-mono">
                                                                                        {student.addedByDetails?.uniqueId || 'N/A'}
                                                                                    </span>
                                                                                    <span className="text-xs font-bold text-gray-900">
                                                                                        {student.addedByDetails?.name || 'N/A'}
                                                                                    </span>
                                                                                    <span className="text-xs font-medium text-gray-500">
                                                                                        {student.addedByDetails?.email || ''}
                                                                                    </span>
                                                                                    {student.addedByDetails?.phone && student.addedByDetails?.phone !== 'N/A' && (
                                                                                        <span className="text-[11px] font-medium text-gray-400 flex items-center gap-1">
                                                                                            <Phone size={10} />
                                                                                            {student.addedByDetails.phone}
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </div>

                                                                {/* Column 3: Actions */}
                                                                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                                                                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-3">Quick Actions</p>
                                                                    <div className="flex flex-col gap-2">
                                                                        <button
                                                                            onClick={() => navigate(`/students/${rowId}`)}
                                                                            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white text-xs font-bold transition-all cursor-pointer border border-emerald-100"
                                                                        >
                                                                            <Eye size={14} />
                                                                            View Student Details
                                                                        </button>

                                                                        {isMultipleUniversityEnabled && !((user?.role === ROLES.ADMIN || user?.role === ROLES.SUPER_ADMIN) && (student.referredByRole === 'Agent' || student.referredByRole === 'Agent Staff')) && (
                                                                            <button
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    navigate(`/search-and-apply?studentId=${rowId}`);
                                                                                }}
                                                                                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white rounded-lg text-xs font-bold transition-all border border-blue-100"
                                                                            >
                                                                                <PlusCircle size={14} />
                                                                                Apply for Program
                                                                            </button>
                                                                        )}

                                                                        {isTrashView ? (
                                                                            <>
                                                                                <button
                                                                                    onClick={() => setRestoreConfirm(student)}
                                                                                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white text-xs font-bold transition-all cursor-pointer border border-indigo-100"
                                                                                >
                                                                                    <RotateCcw size={14} />
                                                                                    Restore Student
                                                                                </button>
                                                                                <button
                                                                                    onClick={() => setPermanentDeleteConfirm(student)}
                                                                                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-red-50 text-red-700 hover:bg-red-600 hover:text-white text-xs font-bold transition-all cursor-pointer border border-red-100"
                                                                                >
                                                                                    <Trash2 size={14} />
                                                                                    Permanent Delete
                                                                                </button>
                                                                            </>
                                                                        ) : (
                                                                            <>
                                                                                {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN) && (
                                                                                    <button
                                                                                        onClick={() => setDeleteConfirm(student)}
                                                                                        className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white text-xs font-bold transition-all cursor-pointer border border-rose-100"
                                                                                    >
                                                                                        <Trash2 size={14} />
                                                                                        Move to Trash
                                                                                    </button>
                                                                                )}
                                                                            </>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination Area */}
                        <div className="bg-gray-50 px-4 py-4 border-t border-gray-200 sm:px-6 rounded-b-xl">
                            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                                <div className="flex flex-col sm:flex-row items-center gap-4 order-2 sm:order-1">
                                    <div className="text-sm text-gray-600 font-medium whitespace-nowrap">
                                        Showing <span className="text-gray-900 font-bold">{pagination.totalItems === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}</span> to <span className="text-gray-900 font-bold">{Math.min(pagination.page * pagination.limit, pagination.totalItems)}</span> of <span className="text-gray-900 font-bold">{pagination.totalItems}</span> students
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-gray-400 font-bold uppercase tracking-wider">Per Page:</span>
                                        <select
                                            value={pagination.limit}
                                            onChange={(e) => handleLimitChange(e.target.value)}
                                            className="bg-white border border-gray-200 rounded-lg text-xs font-bold py-1 px-2.5 outline-none focus:ring-2 focus:ring-blue-500/20 transition-all cursor-pointer shadow-sm text-gray-700"
                                        >
                                            <option value={10}>10</option>
                                            <option value={25}>25</option>
                                            <option value={50}>50</option>
                                            <option value={100}>100</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 order-1 sm:order-2">
                                    <button
                                        onClick={() => handlePageChange(pagination.page - 1)}
                                        disabled={pagination.page === 1}
                                        className={`px-4 py-2 border border-gray-300 rounded-xl text-sm font-bold transition-all ${pagination.page === 1
                                            ? 'bg-gray-50 text-gray-400 cursor-not-allowed border-gray-200'
                                            : 'bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400 cursor-pointer shadow-sm'
                                            }`}
                                    >
                                        Previous
                                    </button>

                                    <div className="flex items-center gap-1.5">
                                        {(() => {
                                            const pages = [];
                                            const totalPages = pagination.totalPages;
                                            const currentPage = pagination.page;

                                            if (totalPages > 0) {
                                                pages.push(
                                                    <button
                                                        key={1}
                                                        onClick={() => handlePageChange(1)}
                                                        className={`w-9 h-9 border rounded-xl text-sm font-bold transition-all ${currentPage === 1
                                                            ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-100'
                                                            : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'
                                                            }`}
                                                    >
                                                        1
                                                    </button>
                                                );
                                            }

                                            if (currentPage > 3) {
                                                pages.push(<span key="dots-1" className="px-1 text-gray-400 font-bold">...</span>);
                                            }

                                            for (let i = Math.max(2, currentPage - 1); i <= Math.min(totalPages - 1, currentPage + 1); i++) {
                                                pages.push(
                                                    <button
                                                        key={i}
                                                        onClick={() => handlePageChange(i)}
                                                        className={`w-9 h-9 border rounded-xl text-sm font-bold transition-all ${currentPage === i
                                                            ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-100'
                                                            : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'
                                                            }`}
                                                    >
                                                        {i}
                                                    </button>
                                                );
                                            }

                                            if (currentPage < totalPages - 2) {
                                                pages.push(<span key="dots-2" className="px-1 text-gray-400 font-bold">...</span>);
                                            }

                                            if (totalPages > 1) {
                                                pages.push(
                                                    <button
                                                        key={totalPages}
                                                        onClick={() => handlePageChange(totalPages)}
                                                        className={`w-9 h-9 border rounded-xl text-sm font-bold transition-all ${currentPage === totalPages
                                                            ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-100'
                                                            : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'
                                                            }`}
                                                    >
                                                        {totalPages}
                                                    </button>
                                                );
                                            }

                                            return pages;
                                        })()}
                                    </div>

                                    <button
                                        onClick={() => handlePageChange(pagination.page + 1)}
                                        disabled={pagination.page === pagination.totalPages}
                                        className={`px-4 py-2 border border-gray-300 rounded-xl text-sm font-bold transition-all ${pagination.page === pagination.totalPages
                                            ? 'bg-gray-50 text-gray-400 cursor-not-allowed border-gray-200'
                                            : 'bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400 cursor-pointer shadow-sm'
                                            }`}
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-16 text-center shadow-sm">
                        <div className="mx-auto w-24 h-24 bg-slate-50 rounded-3xl flex items-center justify-center mb-6 relative">
                            <Users size={48} className="text-slate-300" />
                            {searchTerm && (
                                <div className="absolute -bottom-1 -right-1 p-2 bg-indigo-50 text-indigo-600 rounded-2xl border-2 border-white shadow-sm">
                                    <Search size={16} />
                                </div>
                            )}
                        </div>
                        <h3 className="text-xl font-bold text-slate-800 mb-2">
                            {searchTerm || filterRole !== 'All' || filterStatus !== 'All' || filterCountry !== 'All' || startDate || endDate
                                ? "No matching students found"
                                : isTrashView 
                                    ? "Your trash is empty"
                                    : "No students registered yet"}
                        </h3>
                        <p className="text-slate-500 max-w-sm mx-auto mb-8 font-medium">
                            {searchTerm || filterRole !== 'All' || filterStatus !== 'All' || filterCountry !== 'All' || startDate || endDate
                                ? "Try adjusting your filters or search terms to find what you're looking for."
                                : isTrashView
                                    ? "Removed students will appear here for 30 days before being permanently deleted."
                                    : "Students added manually or via registration links will appear in this list."}
                        </p>
                        <div className="flex items-center justify-center gap-4">
                            {searchTerm || filterRole !== 'All' || filterStatus !== 'All' || filterCountry !== 'All' || startDate || endDate || filterVisaLetter !== 'All' || filterOfferLetter !== 'All' || filterAdmissionLetter !== 'All' ? (
                                <button
                                    onClick={clearFilters}
                                    className="px-6 py-3 bg-indigo-50 text-indigo-700 rounded-2xl font-bold hover:bg-indigo-100 transition-all flex items-center gap-2 cursor-pointer"
                                >
                                    <RotateCcw size={18} />
                                    Reset Filters
                                </button>
                            ) : (
                                !isTrashView && (
                                    <button
                                        onClick={() => setShowAddModal(true)}
                                        className="px-6 py-3 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 shadow-lg shadow-indigo-100 transition-all flex items-center gap-2 cursor-pointer"
                                    >
                                        <Plus size={18} />
                                        Add your first student
                                    </button>
                                )
                            )}
                        </div>
                    </div>
                ))
            }

            {/* Contact Action AlertDialog */}
            <AlertDialog open={!!contactAction} onOpenChange={() => setContactAction(null)}>
                <AlertDialogContent
                    className="w-[95%] sm:max-w-lg rounded-2xl p-4 sm:p-6 overflow-hidden"
                    onPointerDownOutside={() => setContactAction(null)}
                    onEscapeKeyDown={() => setContactAction(null)}
                >
                    <AlertDialogHeader>
                        <div className="flex items-center gap-3 mb-2">
                            <div className={`p-2 rounded-lg ${contactAction?.type === 'phone' ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'}`}>
                                {contactAction?.type === 'phone' ? <Smartphone size={24} /> : <Mail size={24} />}
                            </div>
                            <AlertDialogTitle className="text-lg sm:text-xl font-bold">
                                {contactAction?.type === 'phone' ? 'Contact Student' : 'Email Student'}
                            </AlertDialogTitle>
                        </div>
                        <AlertDialogDescription className="text-gray-600 text-sm">
                            Choose how you would like to reach {contactAction?.student?.firstName} {contactAction?.student?.lastName}.
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <div className="py-4">
                        <div className="p-3 sm:p-4 bg-gray-50 rounded-xl border border-gray-100 flex items-center justify-between gap-4">
                            <div className="min-w-0 flex-1">
                                <p className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase tracking-wider">
                                    {contactAction?.type === 'phone' ? 'Phone Number' : 'Email Address'}
                                </p>
                                <p className="text-xs sm:text-sm font-semibold text-gray-900 mt-0.5 break-all">
                                    {contactAction?.type === 'phone' ? contactLinks.displayPhone : contactLinks.email}
                                </p>
                            </div>
                            <div className={`p-2 rounded-full flex-shrink-0 ${contactAction?.type === 'phone' ? 'bg-emerald-100 text-emerald-600' : 'bg-blue-100 text-blue-600'}`}>
                                {contactAction?.type === 'phone' ? <Phone size={16} /> : <Mail size={16} />}
                            </div>
                        </div>
                    </div>

                    <AlertDialogFooter className="flex flex-col sm:flex-row sm:justify-end gap-3 px-1 sm:px-0">
                        <AlertDialogCancel className="w-full sm:w-auto order-3 sm:order-1 rounded-xl border-2 border-gray-100 hover:bg-gray-50 text-gray-600 font-bold py-2 sm:py-2.5 transition-all text-sm cursor-pointer shadow-sm mt-0">
                            Cancel
                        </AlertDialogCancel>

                        <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 w-full sm:w-auto order-1 sm:order-2">
                            {contactAction?.type === 'phone' ? (
                                <>
                                    <AlertDialogAction
                                        asChild
                                        className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl py-5 sm:py-6 font-bold transition-all shadow-lg shadow-indigo-100 cursor-pointer border-none"
                                    >
                                        <a
                                            href={contactLinks.telHref || '#'}
                                            onClick={(e) => {
                                                if (!contactLinks.hasPhone) {
                                                    e.preventDefault();
                                                    toast.error('Valid phone number not available for this student.');
                                                    return;
                                                }
                                                setContactAction(null);
                                            }}
                                            className="flex items-center justify-center gap-2 px-3 sm:px-5"
                                        >
                                            <Phone size={18} />
                                            <span className="truncate">Make a Call</span>
                                        </a>
                                    </AlertDialogAction>
                                    <AlertDialogAction
                                        asChild
                                        className="w-full sm:w-auto bg-green-600 hover:bg-green-700 text-white rounded-xl py-5 sm:py-6 font-bold transition-all shadow-lg shadow-green-100 cursor-pointer border-none"
                                    >
                                        <a
                                            href={contactLinks.whatsappHref || '#'}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => {
                                                if (!contactLinks.hasPhone) {
                                                    e.preventDefault();
                                                    toast.error('Valid phone number not available for WhatsApp.');
                                                    return;
                                                }
                                                setContactAction(null);
                                            }}
                                            className="flex items-center justify-center gap-2 px-3 sm:px-5"
                                        >
                                            <MessageSquare size={18} />
                                            <span className="truncate">Send WhatsApp</span>
                                        </a>
                                    </AlertDialogAction>
                                </>
                            ) : (
                                <AlertDialogAction
                                    asChild
                                    className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white rounded-xl py-5 sm:py-6 font-bold transition-all shadow-lg shadow-blue-100 cursor-pointer border-none"
                                >
                                    <a
                                        href={contactLinks.mailHref || '#'}
                                        onClick={(e) => {
                                            if (!contactLinks.hasEmail) {
                                                e.preventDefault();
                                                toast.error('Valid email address not available for this student.');
                                                return;
                                            }
                                            setContactAction(null);
                                        }}
                                        className="flex items-center justify-center gap-2 px-3 sm:px-5"
                                    >
                                        <Mail size={18} />
                                        <span className="truncate">Send Mail</span>
                                    </a>
                                </AlertDialogAction>
                            )}
                        </div>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Delete Confirmation AlertDialog */}
            <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete the student{' '}
                            <strong>
                                {deleteConfirm?.firstName} {deleteConfirm?.lastName}
                            </strong>{' '}
                            and their associated record. This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDelete}
                            className="bg-red-600 hover:bg-red-700 focus:ring-red-500"
                        >
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={!!restoreConfirm} onOpenChange={() => setRestoreConfirm(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Restore Student</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to restore the student{' '}
                            <strong>
                                {restoreConfirm?.firstName} {restoreConfirm?.lastName}
                            </strong>
                            ?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleRestore}
                            className="bg-emerald-600 hover:bg-emerald-700"
                        >
                            Restore
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={!!permanentDeleteConfirm} onOpenChange={() => setPermanentDeleteConfirm(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Student Permanently</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete the student{' '}
                            <strong>
                                {permanentDeleteConfirm?.firstName} {permanentDeleteConfirm?.lastName}
                            </strong>
                            . This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handlePermanentDelete}
                            className="bg-red-600 hover:bg-red-700 focus:ring-red-500"
                        >
                            Delete Permanently
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Deletion Error AlertDialog */}
            <AlertDialog open={!!deleteError} onOpenChange={() => setDeleteError(null)}>
                <AlertDialogContent className="border-red-100">
                    <AlertDialogHeader>
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 mb-4">
                            <AlertTriangle className="h-6 w-6 text-red-600" />
                        </div>
                        <AlertDialogTitle className="text-red-600 text-center text-xl font-bold">
                            Cannot Delete Student
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-gray-600 text-center mt-2 text-base">
                            {deleteError}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="sm:justify-center mt-6">
                        <AlertDialogAction
                            onClick={() => setDeleteError(null)}
                            className="bg-red-600 hover:bg-red-700 text-white min-w-[120px] rounded-xl py-2.5 font-semibold transition-all shadow-lg shadow-red-100 focus:ring-red-500 cursor-pointer"
                        >
                            Close
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div >
    );
};

export default StudentList;
