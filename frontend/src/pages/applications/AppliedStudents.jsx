import React, { useState, useEffect } from 'react';
import { Search, X, RefreshCw, Eye, ChevronDown, ChevronUp, Phone, Mail, ChevronRight, Smartphone, MessageSquare, ExternalLink } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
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
import applicationService from '../../services/applicationService';
import { studentService } from '../../services/studentService';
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
        : (docs.admission_letter || docs.admissionLetter || docs['Admission Letter']);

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

const AppliedStudents = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const toast = useToast();
    const { user } = useSelector((state) => state.auth);

    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterRole, setFilterRole] = useState('All');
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
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 10,
        totalItems: 0,
        totalPages: 0,
    });
    const [expandedRows, setExpandedRows] = useState(new Set());
    const [contactAction, setContactAction] = useState(null); // { type: 'phone' | 'email', student: Object }
    const isFrontendMultipleUniversityEnabled =
        String(import.meta.env.VITE_MULTIPLE_UNIVERSITY || "").trim().toLowerCase() === "true";
    const [isBackendMultipleUniversityEnabled, setIsBackendMultipleUniversityEnabled] = useState(false);

    // Fetch applied students on component mount or location query change
    useEffect(() => {
        fetchAppliedStudents();
    }, [location.search]);

    // Fetch unique locations for filters
    useEffect(() => {
        const fetchLocations = async () => {
            try {
                setLocationsLoading(true);
                const res = await studentService.getUniqueLocations({
                    country: filterCountry !== 'All' ? filterCountry : undefined,
                    state: filterState !== 'All' ? filterState : undefined,
                    city: filterCity !== 'All' ? filterCity : undefined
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
    }, [filterCountry, filterState, filterCity]);

    const fetchAppliedStudents = async (page = pagination.page, limit = pagination.limit, overrides = {}) => {
        try {
            setLoading(true);
            const queryParams = new URLSearchParams(location.search);
            const mine = queryParams.get('mine');
            const effectiveSearchTerm = overrides.searchTerm ?? searchTerm;
            const effectiveFilterRole = overrides.filterRole ?? filterRole;
            const effectiveStartDate = overrides.startDate ?? startDate;
            const effectiveEndDate = overrides.endDate ?? endDate;
            const effectiveCountry = overrides.filterCountry ?? filterCountry;
            const effectiveState = overrides.filterState ?? filterState;
            const effectiveCity = overrides.filterCity ?? filterCity;
            const effectiveVisaLetter = overrides.filterVisaLetter ?? filterVisaLetter;
            const effectiveOfferLetter = overrides.filterOfferLetter ?? filterOfferLetter;
            const effectiveAdmissionLetter = overrides.filterAdmissionLetter ?? filterAdmissionLetter;

            const params = {
                page,
                limit,
                mine: mine || undefined,
                search: effectiveSearchTerm,
                role: effectiveFilterRole,
                startDate: effectiveStartDate,
                endDate: effectiveEndDate,
                country: effectiveCountry !== 'All' ? effectiveCountry : undefined,
                state: effectiveState !== 'All' ? effectiveState : undefined,
                city: effectiveCity !== 'All' ? effectiveCity : undefined,
                visaLetterStatus: effectiveVisaLetter !== 'All' ? effectiveVisaLetter : undefined,
                offerLetterStatus: effectiveOfferLetter !== 'All' ? effectiveOfferLetter : undefined,
                admissionLetterStatus: effectiveAdmissionLetter !== 'All' ? effectiveAdmissionLetter : undefined
            };

            const response = await applicationService.getAppliedStudents(params);
            if (typeof response?.featureFlags?.multipleUniversity === 'boolean') {
                setIsBackendMultipleUniversityEnabled(response.featureFlags.multipleUniversity);
            }
            
            // Handle the standardized paginated response format
            if (response.data && response.pagination) {
                setStudents(response.data || []);
                setPagination({
                    page: response.pagination.page,
                    limit: response.pagination.limit,
                    totalItems: response.pagination.total,
                    totalPages: response.pagination.totalPages,
                });
            } else {
                setStudents(response.data || []);
                setPagination(prev => ({
                    ...prev,
                    totalItems: response.data?.length || 0,
                    totalPages: 1
                }));
            }
        } catch (err) {
            console.error('Error fetching applied students:', err);
            toast.error(err.response?.data?.message || 'Failed to fetch applied students');
        } finally {
            setLoading(false);
        }
    };

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= pagination.totalPages) {
            fetchAppliedStudents(newPage, pagination.limit);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    const handleLimitChange = (newLimit) => {
        const limit = parseInt(newLimit);
        setPagination(prev => ({ ...prev, limit, page: 1 }));
        fetchAppliedStudents(1, limit);
    };

    // Server-side filtering is now used, so we use 'students' directly
    const displayedStudents = students;
    const contactLinks = buildStudentContactLinks(contactAction?.student);
    const shouldShowApplicationsColumn = isFrontendMultipleUniversityEnabled || isBackendMultipleUniversityEnabled;

    const handleApplyFilters = () => {
        setPagination(prev => ({ ...prev, page: 1 }));
        fetchAppliedStudents(1, pagination.limit);
    };

    const resetFilters = () => {
        setSearchTerm('');
        setFilterRole('All');
        setStartDate('');
        setEndDate('');
        setFilterCountry('All');
        setFilterState('All');
        setFilterCity('All');
        setFilterVisaLetter('All');
        setFilterOfferLetter('All');
        setFilterAdmissionLetter('All');
        setPagination(prev => ({ ...prev, page: 1 }));
        fetchAppliedStudents(1, pagination.limit, {
            searchTerm: '',
            filterRole: 'All',
            startDate: '',
            endDate: '',
            filterCountry: 'All',
            filterState: 'All',
            filterCity: 'All',
            filterVisaLetter: 'All',
            filterOfferLetter: 'All',
            filterAdmissionLetter: 'All',
        });
    };

    const toggleRow = (rowId) => {
        setExpandedRows((prev) => {
            const next = new Set(prev);
            if (next.has(rowId)) next.delete(rowId);
            else next.add(rowId);
            return next;
        });
    };

    return (
        <div className="p-6">
            {/* Header */}
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Students', link: '/students' },
                    { label: new URLSearchParams(location.search).get('mine') === 'true' ? 'My Applied Students' : 'All Applied Students' }
                ]}
            />

            <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-6">
                <h1 className="text-2xl font-bold text-gray-800">
                    {new URLSearchParams(location.search).get('mine') === 'true' ? 'My Applied Students' : 'All Applied Students'}
                </h1>
            </div>

            {/* Search and Actions Bar */}
            <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm mb-6">
                <div className="flex flex-col gap-4">
                    {/* Row 1: Search, Role, Country */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                        {/* Search */}
                        <div className="relative w-full">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" size={18} />
                            <input
                                type="text"
                                placeholder="Search by name, email, id, phone..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleApplyFilters();
                                }}
                                className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm"
                            />
                            {searchTerm && (
                                <button
                                    onClick={() => setSearchTerm('')}
                                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                                >
                                    <X size={14} />
                                </button>
                            )}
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
                                    <option value="Admin">Role: Admins</option>
                                    <option value="Super Admin">Role: Super Admins</option>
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
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                            </div>
                        </div>
                    </div>

                    {/* Row 2: State, City, Visa, Offer */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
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

                    {/* Row 3: Admission, From, To, Refresh */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                        {/* Admission Letter Filter */}
                        <div className="md:col-span-3">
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
                        </div>

                        {/* From Date */}
                        <div className="md:col-span-3">
                            <div className="relative">
                                <input
                                    type="date"
                                    placeholder="From Date"
                                    value={startDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                    className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm text-gray-500"
                                />
                            </div>
                        </div>

                        {/* To Date */}
                        <div className="md:col-span-3">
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

                        {/* Buttons Row */}
                        <div className="md:col-span-3 flex justify-end gap-3">
                            <button
                                onClick={resetFilters}
                                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200 transition-all flex items-center gap-2 cursor-pointer"
                            >
                                <X size={16} />
                                Clear
                            </button>
                            <button
                                onClick={handleApplyFilters}
                                disabled={loading}
                                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                                <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                                Apply
                            </button>
                        </div>
                    </div>
                </div>

                {/* Results Count */}
                <div className="mt-4 flex items-center justify-between">
                    <div className="text-sm text-gray-600 font-medium">
                        Showing <span className="font-bold text-gray-900">{pagination.totalItems === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}</span> to <span className="font-bold text-gray-900">{Math.min(pagination.page * pagination.limit, pagination.totalItems)}</span> of <span className="font-bold text-gray-900">{pagination.totalItems}</span> students
                    </div>
                </div>
            </div>

            {/* Loading State */}
            {loading && (
                <div className="flex justify-center items-center py-20">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
                </div>
            )}

            {/* Empty State */}
            {!loading && displayedStudents.length === 0 && (
                <div className="bg-white rounded-2xl shadow-md p-12 text-center border border-gray-300">
                    <div className="text-gray-400 mb-4">
                        <svg className="mx-auto h-16 w-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                        </svg>
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 mb-2">No Applied Students Found</h3>
                    <p className="text-gray-500">
                        {searchTerm ? 'Try adjusting your search terms' : 'No students have applied for programs yet'}
                    </p>
                </div>
            )}

            {/* Table */}
            {!loading && displayedStudents.length > 0 && (
                <div className="bg-white rounded-lg shadow overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th className="px-4 py-3 text-center w-10"></th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">S.No.</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nationality</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Registered On</th>
                                    {shouldShowApplicationsColumn && (
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider text-center">Applications</th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {displayedStudents.map((student, index) => {
                                    const rowId = student._id || student.id;
                                    const rowContactLinks = buildStudentContactLinks(student);
                                    const admissionLetterPath = getAdmissionLetterPath(student);
                                    const registeredOnDate = student.createdAt ? new Date(student.createdAt).toLocaleDateString() : 'N/A';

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
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                {student.nationality || 'N/A'}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                {registeredOnDate}
                                            </td>
                                            {shouldShowApplicationsColumn && (
                                                <td className="px-6 py-4 whitespace-nowrap text-center">
                                                    {student.applications && student.applications.length > 0 ? (
                                                        <span className="text-xs font-semibold text-gray-600 bg-gray-100 px-2.5 py-1 rounded-md">
                                                            {student.applications.length} {student.applications.length === 1 ? 'Application' : 'Applications'}
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs font-semibold text-gray-500">N/A</span>
                                                    )}
                                                </td>
                                            )}
                                        </tr>
                                        {expandedRows.has(rowId) && (
                                            <tr className="bg-slate-50/60 border-t border-slate-100">
                                                <td colSpan={shouldShowApplicationsColumn ? 7 : 6} className="px-4 sm:px-6 py-5">
                                                    <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
                                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                                            <div className="flex flex-col gap-3">
                                                                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                                                                    <div className="mb-2">
                                                                        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Nationality</p>
                                                                        <p className="text-sm font-semibold text-gray-800">{student.nationality || 'N/A'}</p>
                                                                    </div>
                                                                </div>
                                                                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                                                                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Registered On</p>
                                                                    <p className="text-sm font-semibold text-gray-800">{registeredOnDate}</p>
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

                                                            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                                                                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-3">Quick Actions</p>
                                                                <div className="flex flex-col gap-2">
                                                                    <button
                                                                        onClick={() => navigate(`/students/${rowId}`)}
                                                                        className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white text-xs font-bold transition-all cursor-pointer border border-emerald-100"
                                                                    >
                                                                        <Eye size={14} />
                                                                        View Personal Profile
                                                                    </button>
                                                                    <button
                                                                        onClick={() => navigate(`/student-applications/${rowId}`)}
                                                                        className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white text-xs font-bold transition-all border border-blue-100"
                                                                    >
                                                                        <Eye size={14} />
                                                                        View Applications
                                                                    </button>
                                                                    {admissionLetterPath && (
                                                                        <a
                                                                            href={getFullUrl(admissionLetterPath)}
                                                                            target="_blank"
                                                                            rel="noopener noreferrer"
                                                                            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white text-xs font-bold transition-all border border-indigo-100"
                                                                        >
                                                                            <ExternalLink size={14} />
                                                                            View Admission Letter
                                                                        </a>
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
            )}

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
        </div>
    );
};

export default AppliedStudents;
