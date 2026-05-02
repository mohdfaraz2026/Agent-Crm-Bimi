import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import axios from 'axios';
import Select, { components } from 'react-select';
import { Search, RotateCcw, BookOpen, Building2, GraduationCap, Layers, Tag, Loader2, Clock, Calendar, ExternalLink, X, User, DollarSign, AlertCircle, Check } from 'lucide-react';
import PageHeader from '../components/layout/PageHeader';
import apiClient from '../services/apiClient';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '../components/ui/dialog';
import { REQUIRED_STUDENT_DOCUMENTS, ROLES } from '../utils/constants';
import { useToast } from '../components/ui/toast';
import { useSelector } from 'react-redux';
import { useSearchParams } from 'react-router-dom';

const API_BASE = import.meta.env.VITE_SEARCH_API_URL || 'https://admin.educationmalaysia.in/api';
const ALL_COUNTRIES = { label: 'Select Country', value: 'ALL', isCustom: false };
const MALAYSIA = { label: 'MALAYSIA', value: 'MYS', isCustom: false };

// ── Toggle: controlled via .env VITE_ENABLE_EXTERNAL_API (true/false)
const ENABLE_EXTERNAL_API = import.meta.env.VITE_ENABLE_EXTERNAL_API !== 'false';

// ── Checkbox Option — with hover row highlight and styled checkbox
const CheckboxOption = (props) => (
    <components.Option {...props}>
        <div
            className={`flex items-center gap-3 px-1 py-1.5 rounded-lg cursor-pointer transition-colors
                ${props.isSelected ? 'bg-blue-50' : props.isFocused ? 'bg-gray-50' : ''}`}
        >
            {/* Checkbox box */}
            <div
                className={`w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 transition-all
                    ${props.isSelected
                        ? 'bg-blue-600 border-blue-600'
                        : props.isFocused
                            ? 'border-blue-400 bg-white'
                            : 'border-gray-300 bg-white'}`}
            >
                {props.isSelected && (
                    <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 10 8">
                        <path d="M1 4l3 3 5-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                )}
            </div>
            {/* Label */}
            <span className={`text-sm leading-tight ${props.isSelected ? 'font-semibold text-blue-800' : 'font-medium text-gray-700'
                }`}>
                {props.label}
            </span>
        </div>
    </components.Option>
);

// Show "N Selected" label
const ValueContainer = ({ children, getValue, ...props }) => {
    const count = getValue().length;
    return (
        <components.ValueContainer {...props}>
            {count > 0 ? <span className="text-sm font-bold text-blue-700">{count} Selected</span> : children}
        </components.ValueContainer>
    );
};

const sel = {
    control: (base, { isFocused }) => ({
        ...base,
        borderRadius: '12px',
        borderColor: isFocused ? '#3b82f6' : '#e5e7eb',
        boxShadow: isFocused ? '0 0 0 2px rgba(59,130,246,0.15)' : 'none',
        minHeight: '44px',
        backgroundColor: '#f9fafb',
        cursor: 'pointer',
        '&:hover': { borderColor: '#93c5fd' },
    }),
    placeholder: (b) => ({ ...b, color: '#9ca3af', fontSize: '0.875rem' }),
    singleValue: (b) => ({ ...b, fontSize: '0.875rem', fontWeight: 700, color: '#1f2937' }),
    menu: (b) => ({
        ...b,
        borderRadius: '14px',
        boxShadow: '0 8px 32px rgba(0,0,0,0.14)',
        border: '1px solid #e5e7eb',
        overflow: 'hidden',
        zIndex: 50,
    }),
    menuList: (b) => ({
        ...b,
        maxHeight: '240px',
        padding: '6px',
        '::-webkit-scrollbar': { width: '4px' },
        '::-webkit-scrollbar-track': { background: 'transparent' },
        '::-webkit-scrollbar-thumb': { background: '#cbd5e1', borderRadius: '4px' },
    }),
    // Let CheckboxOption handle all visual states — base needs no background overrides
    option: (b) => ({
        ...b,
        background: 'transparent',
        padding: '2px 4px',
        cursor: 'pointer',
        '&:active': { background: 'transparent' },
    }),
    loadingMessage: (b) => ({ ...b, color: '#6b7280', fontSize: '0.875rem' }),
    noOptionsMessage: (b) => ({ ...b, color: '#9ca3af', fontSize: '0.875rem' }),
    multiValue: () => ({ display: 'none' }),
    dropdownIndicator: (b) => ({ ...b, color: '#6b7280' }),
    indicatorSeparator: () => ({ display: 'none' }),
};

const joinVals = (arr) => arr.map((o) => o.value).join(',');
const joinApiVals = (arr) => arr.filter(o => typeof o.value === 'number' || (typeof o.value === 'string' && /^\d+$/.test(o.value))).map((o) => o.value).join(',');

const SearchAndApply = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const urlStudentId = searchParams.get('studentId');
    const [countries, setCountries] = useState([ALL_COUNTRIES]);
    const [universities, setUniversities] = useState([]);
    const [levels, setLevels] = useState([]);
    const [categories, setCategories] = useState([]);
    const [specializations, setSpecializations] = useState([]);

    const [loadingUniv, setLoadingUniv] = useState(true);
    const [loadingLevels, setLoadingLevels] = useState(true);
    const [loadingCats, setLoadingCats] = useState(true);
    const [loadingSpecs, setLoadingSpecs] = useState(true);

    // Selections
    const [selectedCountry, setSelectedCountry] = useState(ALL_COUNTRIES);
    const [selectedUniversities, setSelectedUniversities] = useState([]);
    const [selectedLevels, setSelectedLevels] = useState([]);
    const [selectedCategories, setSelectedCategories] = useState([]);
    const [selectedSpecializations, setSelectedSpecializations] = useState([]);
    const [programs, setPrograms] = useState(null);
    const [loadingPrograms, setLoadingPrograms] = useState(false);
    const [error, setError] = useState(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [paginationMeta, setPaginationMeta] = useState(null);

    // Track applied programs
    const { user } = useSelector((state) => state.auth);
    const role = user?.role;
    const isSingleStudentContext = role === ROLES.STUDENT || Boolean(urlStudentId);
    const [appliedProgramIds, setAppliedProgramIds] = useState(new Set());

    // Custom programs from our own backend (merged with API results)
    const [customPrograms, setCustomPrograms] = useState([]);
    const [customUniversities, setCustomUniversities] = useState([]);
    const [filterLoading, setFilterLoading] = useState(false);

    // Apply Modal state
    const [applyModal, setApplyModal] = useState({ open: false, program: null });

    const [appliedStudentsByProgram, setAppliedStudentsByProgram] = useState(new Map());

    // Keep last-used filter params so page changes can re-fetch with same filters
    const lastParams = useRef({});

    // Store all university IDs for use in level/cat/spec fetches
    const allUnivIds = useRef('');
    const filterContainerRef = useRef(null);

    const countryRef = useRef(null);
    const universityRef = useRef(null);
    const levelRef = useRef(null);
    const categoryRef = useRef(null);
    const specializationRef = useRef(null);

    const [openMenu, setOpenMenu] = useState(null);

    // Auto-close menu when clicking outside
    useEffect(() => {
        const handleDocumentClick = (e) => {
            if (!openMenu) return;

            let isInside = false;
            if (openMenu === 'country' && countryRef.current?.contains(e.target)) isInside = true;
            if (openMenu === 'univ' && universityRef.current?.contains(e.target)) isInside = true;
            if (openMenu === 'level' && levelRef.current?.contains(e.target)) isInside = true;
            if (openMenu === 'cat' && categoryRef.current?.contains(e.target)) isInside = true;
            if (openMenu === 'spec' && specializationRef.current?.contains(e.target)) isInside = true;

            if (e.target.closest('.react-select__menu') || e.target.closest('.react-select__control')) {
                isInside = true;
            }

            if (!isInside) {
                setOpenMenu(null);
            }
        };

        document.addEventListener('mousedown', handleDocumentClick);
        return () => {
            document.removeEventListener('mousedown', handleDocumentClick);
        };
    }, [openMenu]);

    // Auto-select university when only 1 is available
    useEffect(() => {
        if (universities.length === 1 && selectedUniversities.length === 0) {
            handleUniversityChange([universities[0]]);
        }
    }, [universities]);

    // Auto-select country when only 1 real country is available (excluding "ALL")
    useEffect(() => {
        const realCountries = countries.filter(c => c.value !== 'ALL');
        if (realCountries.length === 1 && selectedCountry.value === 'ALL') {
            setSelectedCountry(realCountries[0]);
        }
    }, [countries]);

    // ── Helper: fetch programs with no filters (shows everything)
    const loadAllPrograms = useCallback(async () => {
        setError(null);
        setLoadingPrograms(true);
        setCurrentPage(1);

        const isCustom = !!selectedCountry.isCustom;
        const isAll = selectedCountry.value === 'ALL';

        if (!ENABLE_EXTERNAL_API || (isCustom && !isAll)) {
            setPrograms([]);
            setPaginationMeta(null);
            setLoadingPrograms(false);
            return;
        }

        const params = { per_page: 15, page: 1 };
        if (!isAll) params.website = selectedCountry.value;
        lastParams.current = { ...params };

        try {
            const res = await axios.get(`${API_BASE}/multiple-search-and-apply/programs`, { params });
            setPrograms(res.data?.data || []);
            setPaginationMeta(res.data?.pagination || null);
        } catch { setError('Failed to load programs.'); }
        finally { setLoadingPrograms(false); }
    }, [selectedCountry]);

    useEffect(() => {
        apiClient.get('/applications', { params: { limit: 2000 } })
            .then((res) => {
                const apps = res.data?.data || [];
                const nextMap = new Map();

                apps.forEach((app) => {
                    const programId = app?.programId?.toString?.();
                    const studentId = (app?.studentId?._id || app?.studentId)?.toString?.();
                    if (!programId || !studentId) return;

                    if (!nextMap.has(programId)) {
                        nextMap.set(programId, new Set());
                    }
                    nextMap.get(programId).add(studentId);
                });

                setAppliedStudentsByProgram(nextMap);
            })
            .catch((err) => {
                console.error('Failed to fetch applications for Search & Apply modal:', err);
                setAppliedStudentsByProgram(new Map());
            });
    }, []);

    // ── Fetch custom programs and universities from our backend (runs once)
    useEffect(() => {
        Promise.all([
            apiClient.get('/custom-programs/search'),
            apiClient.get('/custom-programs/universities')
        ]).then(([pRes, uRes]) => {
            setCustomPrograms(pRes.data?.data || []);
            setCustomUniversities(uRes.data?.data || []);
        }).catch(() => { });
    }, []);

    useEffect(() => {
        let endpoint = null;
        if (role === ROLES.STUDENT) {
            endpoint = '/applications';
        } else if (urlStudentId) {
            endpoint = `/applications/student/${urlStudentId}`;
        }

        if (endpoint) {
            apiClient.get(endpoint)
                .then((res) => {
                    const data = res.data?.data || [];
                    // Handle both direct array and nested object { applications: [] }
                    const apps = Array.isArray(data) ? data : (data.applications || []);
                    const ids = new Set(apps.map(a => a.programId?.toString()));
                    setAppliedProgramIds(ids);
                })
                .catch(err => console.error('Failed to fetch applications:', err));
        } else {
            setAppliedProgramIds(new Set());
        }
    }, [role, urlStudentId]);

    // ── Load countries (background, non-blocking)
    useEffect(() => {
        if (!ENABLE_EXTERNAL_API) {
            // Only show countries derived from custom universities
            const customCountryList = Array.from(new Set(customUniversities.map(u => u.country))).filter(Boolean);
            const customCountryOpts = customCountryList.map(c => ({ label: c, value: c, isCustom: true }));
            setCountries([ALL_COUNTRIES, ...customCountryOpts]);
            return;
        }
        axios.get(`${API_BASE}/search-and-apply/countries`)
            .then((r) => {
                const data = r.data?.data || [];
                const apiCountries = data.map((c) => ({ label: c.name, value: c.website, isCustom: false }));
                const customCountryList = Array.from(new Set(customUniversities.map(u => u.country))).filter(Boolean);
                const customCountryOpts = customCountryList.map(c => ({ label: `${c} (Custom)`, value: c, isCustom: true }));
                const finalCountries = [...apiCountries];
                customCountryOpts.forEach(cc => {
                    if (!finalCountries.find(x => x.value === cc.value)) finalCountries.push(cc);
                });
                setCountries([ALL_COUNTRIES, ...finalCountries]);
            }).catch(() => { });
    }, [customUniversities]);

    // ── Load universities then chain levels/cats/specs
    useEffect(() => {
        const w = selectedCountry.value;
        const isAll = w === 'ALL';

        setLoadingUniv(true);
        if (isAll) {
            setUniversities([]);
            setLevels([]);
            setCategories([]);
            setSpecializations([]);
            setLoadingUniv(false);
            setLoadingLevels(false);
            setLoadingCats(false);
            setLoadingSpecs(false);
            loadAllPrograms();
            return;
        }
        if (selectedCountry.isCustom || !ENABLE_EXTERNAL_API) {
            const localUnivs = customUniversities
                .filter(u => u.country === w)
                .map(u => ({ label: `${u.university_name}`, value: u._id }));
            setUniversities(localUnivs);
            allUnivIds.current = '';
            const countryPrograms = customPrograms.filter(p => p.university?.country === w);
            const uniqueLevels = Array.from(new Set(countryPrograms.map(p => p.level))).filter(Boolean);
            setLevels(uniqueLevels.map(l => ({ label: l, value: l })));
            const catMap = new Map();
            countryPrograms.forEach(p => { if (p.course_category) catMap.set(p.course_category.id, p.course_category.name); });
            setCategories(Array.from(catMap.entries()).map(([id, name]) => ({ label: name, value: id })));
            const specMap = new Map();
            countryPrograms.forEach(p => { if (p.course_specialization) specMap.set(p.course_specialization.id, p.course_specialization.name); });
            setSpecializations(Array.from(specMap.entries()).map(([id, name]) => ({ label: name, value: id })));
            setLoadingUniv(false); setLoadingLevels(false); setLoadingCats(false); setLoadingSpecs(false);
            loadAllPrograms();
            return;
        }

        axios.get(`${API_BASE}/search-and-apply/universities`, { params: { website: w } })
            .then((r) => {
                const data = r.data?.data || [];
                const apiUnivs = data.map((u) => ({ label: u.name, value: u.id }));
                const localUnivs = customUniversities.filter(u => u.country === w).map(u => ({ label: `${u.university_name} (Custom)`, value: u._id }));
                const opts = [...apiUnivs, ...localUnivs];
                setUniversities(opts);
                const apiIds = apiUnivs.map((o) => o.value).join(',');
                allUnivIds.current = apiIds;
                const params = { website: w };
                if (apiIds) params.university_id = apiIds;
                axios.get(`${API_BASE}/multiple-search-and-apply/levels`, { params }).then((r) => setLevels((r.data?.data || []).map((x) => ({ label: x.level, value: x.level })))).catch(() => {}).finally(() => setLoadingLevels(false));
                axios.get(`${API_BASE}/multiple-search-and-apply/categories`, { params }).then((r) => setCategories((r.data?.data || []).map((x) => ({ label: x.name, value: x.id })))).catch(() => {}).finally(() => setLoadingCats(false));
                axios.get(`${API_BASE}/multiple-search-and-apply/specializations`, { params }).then((r) => setSpecializations((r.data?.data || []).map((x) => ({ label: x.name, value: x.id })))).catch(() => {}).finally(() => setLoadingSpecs(false));
                setLoadingUniv(false);
                loadAllPrograms();
            })
            .catch(() => { setLoadingLevels(false); setLoadingCats(false); setLoadingSpecs(false); })
            .finally(() => setLoadingUniv(false));
    }, [loadAllPrograms, selectedCountry, customUniversities, customPrograms]);

    // ── When University changes → reload Levels + Categories + Specializations
    const handleUniversityChange = useCallback((vals) => {
        const newUnivs = vals || [];
        setSelectedUniversities(newUnivs);
        setSelectedLevels([]);
        setSelectedCategories([]);
        setSelectedSpecializations([]);

        const w = selectedCountry.value;
        const ids = newUnivs.length ? joinVals(newUnivs) : allUnivIds.current;
        const params = { website: w };
        if (ids) params.university_id = ids;

        if (selectedCountry.isCustom || !ENABLE_EXTERNAL_API) {
            const univIds = newUnivs.map(u => u.value);
            const univPrograms = customPrograms.filter(p => {
                if (p.university?.country !== w) return false;
                if (univIds.length > 0 && !univIds.includes(p.university_id)) return false;
                return true;
            });
            const uniqueLevels = Array.from(new Set(univPrograms.map(p => p.level))).filter(Boolean);
            setLevels(uniqueLevels.map(l => ({ label: l, value: l })));
            const catMap = new Map();
            univPrograms.forEach(p => { if (p.course_category) catMap.set(p.course_category.id, p.course_category.name); });
            setCategories(Array.from(catMap.entries()).map(([id, name]) => ({ label: name, value: id })));
            const specMap = new Map();
            univPrograms.forEach(p => { if (p.course_specialization) specMap.set(p.course_specialization.id, p.course_specialization.name); });
            setSpecializations(Array.from(specMap.entries()).map(([id, name]) => ({ label: name, value: id })));
            setLoadingLevels(false); setLoadingCats(false); setLoadingSpecs(false);
            return;
        }

        setLoadingLevels(true);
        axios.get(`${API_BASE}/multiple-search-and-apply/levels`, { params }).then((r) => setLevels((r.data?.data || []).map((x) => ({ label: x.level, value: x.level })))).catch(() => {}).finally(() => setLoadingLevels(false));
        setLoadingCats(true);
        axios.get(`${API_BASE}/multiple-search-and-apply/categories`, { params }).then((r) => setCategories((r.data?.data || []).map((x) => ({ label: x.name, value: x.id })))).catch(() => {}).finally(() => setLoadingCats(false));
        setLoadingSpecs(true);
        axios.get(`${API_BASE}/multiple-search-and-apply/specializations`, { params }).then((r) => setSpecializations((r.data?.data || []).map((x) => ({ label: x.name, value: x.id })))).catch(() => {}).finally(() => setLoadingSpecs(false));
    }, [selectedCountry, customPrograms]);

    // ── When Level changes → reload Categories + Specializations
    const handleLevelChange = useCallback((vals) => {
        const newLevels = vals || [];
        setSelectedLevels(newLevels);
        setSelectedCategories([]);
        setSelectedSpecializations([]);

        const w = selectedCountry.value;
        const ids = selectedUniversities.length ? joinVals(selectedUniversities) : allUnivIds.current;
        const params = { website: w };
        if (ids) params.university_id = ids;
        if (newLevels.length) params.level = joinVals(newLevels);

        if (selectedCountry.isCustom || !ENABLE_EXTERNAL_API) {
            const univIds = selectedUniversities.map(u => u.value);
            const levelVals = newLevels.map(l => l.value);
            const levelPrograms = customPrograms.filter(p => {
                if (p.university?.country !== w) return false;
                if (univIds.length > 0 && !univIds.includes(p.university_id)) return false;
                if (levelVals.length > 0 && !levelVals.includes(p.level)) return false;
                return true;
            });
            const catMap = new Map();
            levelPrograms.forEach(p => { if (p.course_category) catMap.set(p.course_category.id, p.course_category.name); });
            setCategories(Array.from(catMap.entries()).map(([id, name]) => ({ label: name, value: id })));
            const specMap = new Map();
            levelPrograms.forEach(p => { if (p.course_specialization) specMap.set(p.course_specialization.id, p.course_specialization.name); });
            setSpecializations(Array.from(specMap.entries()).map(([id, name]) => ({ label: name, value: id })));
            setLoadingCats(false); setLoadingSpecs(false);
            return;
        }

        setLoadingCats(true);
        axios.get(`${API_BASE}/multiple-search-and-apply/categories`, { params }).then((r) => setCategories((r.data?.data || []).map((x) => ({ label: x.name, value: x.id })))).catch(() => {}).finally(() => setLoadingCats(false));
        setLoadingSpecs(true);
        axios.get(`${API_BASE}/multiple-search-and-apply/specializations`, { params }).then((r) => setSpecializations((r.data?.data || []).map((x) => ({ label: x.name, value: x.id })))).catch(() => {}).finally(() => setLoadingSpecs(false));
    }, [selectedUniversities, selectedCountry, customPrograms]);

    // ── When Category changes → reload Specializations only
    const handleCategoryChange = useCallback((vals) => {
        const newCats = vals || [];
        setSelectedCategories(newCats);
        setSelectedSpecializations([]);

        const w = selectedCountry.value;
        const ids = selectedUniversities.length ? joinVals(selectedUniversities) : allUnivIds.current;
        const params = { website: w };
        if (ids) params.university_id = ids;
        if (selectedLevels.length) params.level = joinVals(selectedLevels);
        if (newCats.length) params.course_category_id = joinVals(newCats);

        if (selectedCountry.isCustom || !ENABLE_EXTERNAL_API) {
            const univIds = selectedUniversities.map(u => u.value);
            const levelVals = selectedLevels.map(l => l.value);
            const catVals = newCats.map(c => c.value);
            const catPrograms = customPrograms.filter(p => {
                if (p.university?.country !== w) return false;
                if (univIds.length > 0 && !univIds.includes(p.university_id)) return false;
                if (levelVals.length > 0 && !levelVals.includes(p.level)) return false;
                if (catVals.length > 0 && !catVals.includes(p.course_category_id)) return false;
                return true;
            });
            const specMap = new Map();
            catPrograms.forEach(p => { if (p.course_specialization) specMap.set(p.course_specialization.id, p.course_specialization.name); });
            setSpecializations(Array.from(specMap.entries()).map(([id, name]) => ({ label: name, value: id })));
            setLoadingSpecs(false);
            return;
        }

        setLoadingSpecs(true);
        axios.get(`${API_BASE}/multiple-search-and-apply/specializations`, { params }).then((r) => setSpecializations((r.data?.data || []).map((x) => ({ label: x.name, value: x.id })))).catch(() => {}).finally(() => setLoadingSpecs(false));
    }, [selectedUniversities, selectedLevels, selectedCountry, customPrograms]);

    // ── Apply Filter (always reset to page 1)
    const handleApplyFilter = async () => {
        setError(null);
        setLoadingPrograms(true);
        setCurrentPage(1);
        const isAll = selectedCountry.value === 'ALL';
        const params = { per_page: 15, page: 1 };
        if (!isAll) params.website = selectedCountry.value;
        if (selectedUniversities.length) params.university_id = joinApiVals(selectedUniversities);
        if (selectedLevels.length) params.level = joinVals(selectedLevels);
        if (selectedCategories.length) params.course_category_id = joinApiVals(selectedCategories);
        if (selectedSpecializations.length) params.specialization_id = joinApiVals(selectedSpecializations);
        lastParams.current = { ...params };

        if (!ENABLE_EXTERNAL_API || (selectedCountry.isCustom && !isAll)) {
            setPrograms([]);
            setPaginationMeta(null);
            setLoadingPrograms(false);
            return;
        }

        try {
            const res = await axios.get(`${API_BASE}/multiple-search-and-apply/programs`, { params });
            setPrograms(res.data?.data || []);
            setPaginationMeta(res.data?.pagination || null);
        } catch {
            setError('Failed to load programs. Please try again.');
        } finally {
            setLoadingPrograms(false);
        }
    };

    // ── Page change (re-fetch with same filters, different page)
    const handlePageChange = async (newPage) => {
        if (newPage === currentPage || newPage < 1) return;
        const meta = paginationMeta;
        if (meta && newPage > meta.last_page) return;
        setError(null);
        setLoadingPrograms(true);
        setCurrentPage(newPage);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (selectedCountry.isCustom) {
            setPrograms([]);
            setPaginationMeta(null);
            setLoadingPrograms(false);
            return;
        }

        const params = { ...lastParams.current, page: newPage };
        try {
            const res = await axios.get(`${API_BASE}/multiple-search-and-apply/programs`, { params });
            setPrograms(res.data?.data || []);
            setPaginationMeta(res.data?.pagination || null);
        } catch {
            setError('Failed to load page. Please try again.');
        } finally {
            setLoadingPrograms(false);
        }
    };

    // ── Clear Filter — goes back to ALL_COUNTRIES
    const handleClearFilter = () => {
        setSelectedCountry(ALL_COUNTRIES);
        setSelectedUniversities([]); setSelectedLevels([]); setSelectedCategories([]); setSelectedSpecializations([]);
        setError(null); setCurrentPage(1); setPaginationMeta(null);
        lastParams.current = { per_page: 15, page: 1 };
        setUniversities([]); setLevels([]); setCategories([]); setSpecializations([]);

        if (!ENABLE_EXTERNAL_API) {
            setPrograms([]);
            setLoadingPrograms(false);
            return;
        }

        setLoadingPrograms(true);
        axios.get(`${API_BASE}/multiple-search-and-apply/programs`, { params: lastParams.current })
            .then((res) => { setPrograms(res.data?.data || []); setPaginationMeta(res.data?.pagination || null); })
            .catch(() => setError('Failed to load programs.'))
            .finally(() => setLoadingPrograms(false));
    };

    const Spinner = () => <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400 ml-1 inline-block" />;

    // ── Client-side filter for custom programs
    const filteredCustomPrograms = useMemo(() => {
        const isAll = selectedCountry.value === 'ALL';
        return customPrograms.filter(p => {
            // Country filter
            if (!isAll && p.university?.country !== selectedCountry.value) return false;

            // University filter
            if (selectedUniversities.length > 0) {
                const univIds = selectedUniversities.map(u => u.value);
                if (!univIds.includes(p.university_id)) return false;
            }

            // Level filter
            if (selectedLevels.length > 0) {
                const levels = selectedLevels.map(l => l.value);
                if (!levels.includes(p.level)) return false;
            }

            // Category filter
            if (selectedCategories.length > 0) {
                const catIds = selectedCategories.map(c => c.value);
                if (!catIds.includes(p.course_category_id)) return false;
            }

            // Specialization filter
            if (selectedSpecializations.length > 0) {
                const specIds = selectedSpecializations.map(s => s.value);
                if (!specIds.includes(p.specialization_id)) return false;
            }

            return true;
        });
    }, [customPrograms, selectedCountry, selectedUniversities, selectedLevels, selectedCategories, selectedSpecializations]);

    const allDisplayPrograms = useMemo(() => {
        return [...filteredCustomPrograms, ...(programs || [])];
    }, [filteredCustomPrograms, programs]);

    const totalProgramsCount = (paginationMeta?.total || 0) + filteredCustomPrograms.length;

    return (
        <div className="p-4 sm:p-6 max-w-[1600px] mx-auto space-y-6 pb-20">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Search & Apply' }
                ]}
            />
            <PageHeader
                title="Search & Apply"
                subtitle="Explore thousands of programs across global universities and apply in a few clicks."
            />

            {/* Filter Card */}
            <h2 className="text-sm font-black text-gray-700 uppercase tracking-widest">Filter Programs</h2>

            {/* Row 1 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Country — locked to Malaysia */}
                <div ref={countryRef}>
                    <label className="text-xs font-black uppercase tracking-widest text-gray-500 mb-2 block">Country</label>
                    <Select
                        options={countries}
                        value={selectedCountry}
                        isSearchable={true}
                        isClearable={false}
                        styles={sel}
                        onChange={(v) => {
                            if (v) {
                                setSelectedCountry(v);
                                setSelectedUniversities([]);
                                setSelectedLevels([]);
                                setSelectedCategories([]);
                                setSelectedSpecializations([]);
                            }
                        }}
                        menuIsOpen={openMenu === 'country'}
                        onMenuOpen={() => setOpenMenu('country')}
                        onMenuClose={() => setOpenMenu(null)}
                    />
                </div>

                {/* University */}
                <div ref={universityRef}>
                    <label className="text-xs font-black uppercase tracking-widest text-gray-500 mb-2 block">
                        University {loadingUniv && <Spinner />}
                        {selectedUniversities.length > 0 && <span className="text-blue-600 ml-1">({selectedUniversities.length})</span>}
                    </label>
                    <Select
                        isMulti
                        isDisabled={selectedCountry.value === 'ALL'}
                        isLoading={loadingUniv}
                        options={universities}
                        value={selectedUniversities}
                        onChange={handleUniversityChange}
                        placeholder={loadingUniv ? 'Loading...' : 'Select universities...'}
                        styles={sel}
                        components={{ Option: CheckboxOption, ValueContainer }}
                        closeMenuOnSelect={false}
                        hideSelectedOptions={false}
                        menuIsOpen={openMenu === 'univ'}
                        onMenuOpen={() => setOpenMenu('univ')}
                        onMenuClose={() => setOpenMenu(null)}
                    />
                </div>

                {/* Level */}
                <div ref={levelRef}>
                    <label className="text-xs font-black uppercase tracking-widest text-gray-500 mb-2 block">
                        Level {loadingLevels && <Spinner />}
                        {selectedLevels.length > 0 && <span className="text-blue-600 ml-1">({selectedLevels.length})</span>}
                    </label>
                    <Select
                        isMulti
                        isDisabled={selectedCountry.value === 'ALL'}
                        isLoading={loadingLevels}
                        options={levels}
                        value={selectedLevels}
                        onChange={handleLevelChange}
                        placeholder={loadingLevels ? 'Loading...' : 'Select levels...'}
                        styles={sel}
                        components={{ Option: CheckboxOption, ValueContainer }}
                        closeMenuOnSelect={false}
                        hideSelectedOptions={false}
                        menuIsOpen={openMenu === 'level'}
                        onMenuOpen={() => setOpenMenu('level')}
                        onMenuClose={() => setOpenMenu(null)}
                    />
                </div>

                {/* Course Category */}
                <div ref={categoryRef}>
                    <label className="text-xs font-black uppercase tracking-widest text-gray-500 mb-2 block">
                        Course Category {loadingCats && <Spinner />}
                        {selectedCategories.length > 0 && <span className="text-blue-600 ml-1">({selectedCategories.length})</span>}
                    </label>
                    <Select
                        isMulti
                        isDisabled={selectedCountry.value === 'ALL'}
                        isLoading={loadingCats}
                        options={categories}
                        value={selectedCategories}
                        onChange={handleCategoryChange}
                        placeholder={loadingCats ? 'Loading...' : 'Select categories...'}
                        styles={sel}
                        components={{ Option: CheckboxOption, ValueContainer }}
                        closeMenuOnSelect={false}
                        hideSelectedOptions={false}
                        menuIsOpen={openMenu === 'cat'}
                        onMenuOpen={() => setOpenMenu('cat')}
                        onMenuClose={() => setOpenMenu(null)}
                    />
                </div>
            </div>

            {/* Row 2 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                <div className="sm:col-span-2 lg:col-span-2" ref={specializationRef}>
                    <label className="text-xs font-black uppercase tracking-widest text-gray-500 mb-2 block">
                        Specialization {loadingSpecs && <Spinner />}
                        {selectedSpecializations.length > 0 && <span className="text-blue-600 ml-1">({selectedSpecializations.length})</span>}
                    </label>
                    <Select
                        isMulti
                        isDisabled={selectedCountry.value === 'ALL'}
                        isLoading={loadingSpecs}
                        options={specializations}
                        value={selectedSpecializations}
                        onChange={(v) => setSelectedSpecializations(v || [])}
                        placeholder={loadingSpecs ? 'Loading...' : 'Select specializations...'}
                        styles={sel}
                        components={{ Option: CheckboxOption, ValueContainer }}
                        closeMenuOnSelect={false}
                        hideSelectedOptions={false}
                        menuIsOpen={openMenu === 'spec'}
                        onMenuOpen={() => setOpenMenu('spec')}
                        onMenuClose={() => setOpenMenu(null)}
                    />
                </div>
                <div className="sm:col-span-2 lg:col-span-2 flex flex-col sm:flex-row gap-3">
                    <button
                        onClick={handleApplyFilter}
                        disabled={loadingPrograms}
                        className="flex-1 flex items-center justify-center gap-2 px-5 py-3 bg-blue-600 text-white rounded-xl font-bold text-sm hover:bg-blue-700 active:scale-95 transition-all shadow-lg shadow-blue-100 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                        {loadingPrograms ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                        {loadingPrograms ? 'Searching...' : 'Apply Filter'}
                    </button>
                    <button
                        onClick={handleClearFilter}
                        disabled={loadingPrograms}
                        className="flex-1 flex items-center justify-center gap-2 px-5 py-3 bg-red-50 border-2 border-red-200 text-red-600 rounded-xl font-bold text-sm hover:bg-red-100 active:scale-95 transition-all disabled:opacity-60"
                    >
                        <RotateCcw className="w-4 h-4" /> Clear Filter
                    </button>
                </div>
            </div>

            {/* Results */}
            {
                error ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center">
                        <p className="text-gray-900 font-bold">Something went wrong</p>
                        <p className="text-gray-400 text-sm mt-1">{error}</p>
                    </div>
                ) : loadingPrograms ? (
                    <div className="flex flex-col items-center justify-center py-32 text-center">
                        <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center mb-5">
                            <Loader2 className="w-10 h-10 text-blue-500 animate-spin" />
                        </div>
                        <p className="text-gray-900 font-black text-lg">Searching Programs...</p>
                        <p className="text-gray-400 text-sm mt-1">Please wait while we fetch the best options for you.</p>
                    </div>
                ) : (allDisplayPrograms.length === 0 && programs === null) ? (
                    <div className="flex flex-col items-center justify-center py-24 text-center">
                        <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center mb-5">
                            <BookOpen className="w-10 h-10 text-blue-300" />
                        </div>
                        <p className="text-gray-900 font-black text-lg">Apply filter to get data.</p>
                        <p className="text-gray-400 text-sm mt-1">Click Apply Filter to browse programs.</p>
                    </div>
                ) : allDisplayPrograms.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-24 text-center">
                        <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mb-5">
                            <Search className="w-10 h-10 text-amber-300" />
                        </div>
                        <p className="text-gray-900 font-black text-lg">No Programs Found</p>
                        <p className="text-gray-400 text-sm mt-1">Try adjusting your filters.</p>
                    </div>
                ) : (
                    <>
                        <p className="text-base font-black text-gray-700">
                            <span className="text-blue-600">{totalProgramsCount}</span> Programs Found
                            {paginationMeta && (
                                <span className="text-gray-400 font-normal ml-2">
                                    — Page {currentPage} of {paginationMeta.last_page}
                                </span>
                            )}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {/* Custom programs are always shown first, then API programs */}
                            {allDisplayPrograms.map((p, i) => (
                                <ProgramCard
                                    key={p.id || i}
                                    program={p}
                                    user={user}
                                    isApplied={isSingleStudentContext && appliedProgramIds.has((p.id || p._id || p.course_id)?.toString())}
                                    onApply={(prog) => setApplyModal({ open: true, program: prog })}
                                />
                            ))}
                        </div>

                        {/* Pagination */}
                        {paginationMeta && paginationMeta.last_page > 1 && (
                            <Pagination
                                currentPage={currentPage}
                                lastPage={paginationMeta.last_page}
                                onPageChange={handlePageChange}
                                loading={loadingPrograms}
                            />
                        )}
                    </>
                )
            }

            {/* Apply Modal */}
            <ApplyModal
                open={applyModal.open}
                program={applyModal.program}
                forcedStudentId={urlStudentId}
                appliedStudentsByProgram={appliedStudentsByProgram}
                onClose={() => setApplyModal({ open: false, program: null })}
                onApplySuccess={(programId, studentId) => {
                    if (isSingleStudentContext) {
                        setAppliedProgramIds(prev => new Set([...prev, programId?.toString()]));
                    }
                    if (programId && studentId) {
                        setAppliedStudentsByProgram((prev) => {
                            const next = new Map(prev);
                            const key = programId.toString();
                            const existing = next.get(key) || new Set();
                            next.set(key, new Set([...existing, studentId.toString()]));
                            return next;
                        });
                    }
                    setApplyModal({ open: false, program: null });
                    // Clear studentId from URL after successful application
                    setSearchParams({});
                }}
            />
        </div>
    );
};

const ProgramCard = ({ program: p, onApply, isApplied, user }) => {
    const uni = p.university?.name || '—';
    const name = p.course_name || '—';
    const level = p.level || '';
    const cat = p.course_category?.name || '';
    const spec = p.course_specialization?.name || '';
    const dur = p.duration || '';
    const intake = p.intake || '';
    const studyMode = p.study_mode || '';
    const tuitionFee = p.tution_fee;
    const totalFee = p.total_fee;
    const totalTuitionFee = p.total_tuition_fee;
    const deadline = p.application_deadline;
    const commission = p.commission;

    const isStudent = user?.role === ROLES.STUDENT;

    const formatVal = (val) => (val === undefined || val === null || val === '') ? 'N/A' : val;

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm hover:shadow-md hover:border-blue-200 transition-all duration-200 flex flex-col overflow-hidden group">
            <div className="h-1.5 bg-gradient-to-r from-blue-500 to-indigo-500 shrink-0" />
            <div className="p-6 flex flex-col flex-1 gap-4">
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 bg-blue-50 rounded-lg flex items-center justify-center shrink-0">
                        <Building2 className="w-4 h-4 text-blue-600" />
                    </div>
                    <p className="text-xs font-black uppercase tracking-widest text-blue-600 line-clamp-1">{uni}</p>
                </div>
                <h3 className="text-base font-black text-gray-900 leading-snug line-clamp-2 group-hover:text-blue-700 transition-colors">{name}</h3>
                <div className="flex flex-wrap gap-2">
                    {level && <span className="flex items-center gap-1.5 px-3 py-1 bg-indigo-50 text-indigo-700 text-[11.5px] font-bold rounded-full border border-indigo-100"><GraduationCap className="w-3.5 h-3.5" />{level}</span>}
                    {cat && <span className="flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-700 text-[11.5px] font-bold rounded-full border border-emerald-100"><Layers className="w-3.5 h-3.5" />{cat}</span>}
                    {spec && <span className="flex items-center gap-1.5 px-3 py-1 bg-purple-50 text-purple-700 text-[11.5px] font-bold rounded-full border border-purple-100"><Tag className="w-3.5 h-3.5" />{spec}</span>}
                </div>
                {studyMode && (
                    <div className="min-w-0">
                        <p className="text-xs text-gray-700 leading-normal break-words">
                            <span className="font-black text-gray-900 uppercase tracking-wide text-[11px]">Study Mode:</span>{' '}
                            <span className="font-bold text-gray-900">{studyMode}</span>
                        </p>
                    </div>
                )}
                <div className="pt-4 border-t border-gray-100 flex flex-col gap-4">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-4">
                        {dur && (
                            <div className="flex items-start gap-2 min-w-0">
                                <div className="w-7 h-7 bg-blue-50 rounded-md flex items-center justify-center shrink-0">
                                    <Clock className="w-4 h-4 text-blue-500" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 leading-none mb-1">Duration</p>
                                    <p className="text-sm font-bold text-gray-700 leading-tight break-words">{dur}</p>
                                </div>
                            </div>
                        )}
                        <div className="flex items-start gap-2 min-w-0">
                            <div className="w-7 h-7 bg-emerald-50 rounded-md flex items-center justify-center shrink-0">
                                <DollarSign className="w-4 h-4 text-emerald-500" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 leading-none mb-1">Tuition Fee</p>
                                <p className="text-sm font-bold text-gray-700 leading-tight break-words">{formatVal(tuitionFee)}</p>
                            </div>
                        </div>
                        <div className="flex items-start gap-2 min-w-0">
                            <div className="w-7 h-7 bg-purple-50 rounded-md flex items-center justify-center shrink-0">
                                <DollarSign className="w-4 h-4 text-purple-500" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 leading-none mb-1">Total Fee</p>
                                <p className="text-sm font-bold text-gray-700 leading-tight break-words">{formatVal(totalFee)}</p>
                            </div>
                        </div>
                        <div className="flex items-start gap-2 min-w-0">
                            <div className="w-7 h-7 bg-teal-50 rounded-md flex items-center justify-center shrink-0">
                                <DollarSign className="w-4 h-4 text-teal-500" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 leading-none mb-1">Total Tuition</p>
                                <p className="text-sm font-bold text-gray-700 leading-tight break-words">{formatVal(totalTuitionFee)}</p>
                            </div>
                        </div>

                        {intake && (
                            <div className="col-span-2 flex items-start gap-2 min-w-0 pt-2 border-t border-gray-50">
                                <div className="w-7 h-7 bg-indigo-50 rounded-md flex items-center justify-center shrink-0">
                                    <Calendar className="w-4 h-4 text-indigo-500" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 leading-none mb-1">Intake Period</p>
                                    <p className="text-sm font-bold text-gray-700 leading-tight break-words">{intake}</p>
                                </div>
                            </div>
                        )}

                        <div className="col-span-2 flex items-start gap-2 min-w-0 pt-2 border-t border-gray-50">
                            <div className="w-7 h-7 bg-red-50 rounded-md flex items-center justify-center shrink-0">
                                <AlertCircle className="w-4 h-4 text-red-500" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 leading-none mb-1">Application Deadline</p>
                                <p className="text-sm font-bold text-gray-700 leading-tight break-words">{formatVal(deadline)}</p>
                            </div>
                        </div>
                    </div>

                    {!isStudent && (
                        <div className="bg-blue-50/50 border border-blue-100 rounded-xl px-3 py-2.5 flex items-center justify-between mt-1">
                            <div className="flex items-center gap-2">
                                <Tag className="w-4 h-4 text-blue-600" />
                                <span className="text-[11px] font-black uppercase tracking-widest text-blue-800">Agent Commission</span>
                            </div>
                            <span className="text-sm font-black text-blue-700">{formatVal(commission)}</span>
                        </div>
                    )}
                </div>
                <button
                    onClick={() => !isApplied && onApply(p)}
                    disabled={isApplied}
                    className={`mt-auto flex items-center justify-center gap-2 w-full py-3 text-sm font-bold rounded-xl transition-all ${isApplied
                        ? 'bg-gray-100 text-gray-400 cursor-not-allowed border border-gray-200'
                        : 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-100 active:scale-95'
                        }`}>
                    {isApplied ? (
                        <>Applied</>
                    ) : (
                        <><ExternalLink className="w-3 h-3" /> Apply Now</>
                    )}
                </button>
            </div>
        </div>
    );
};

// ── Apply Modal
const STUDENT_PAGE_SIZE = 25;

const ApplyModal = ({ open, program: p, forcedStudentId, appliedStudentsByProgram, onClose, onApplySuccess }) => {
    const [students, setStudents] = useState([]);
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [selectedStudent, setSelectedStudent] = useState(null);
    const [docError, setDocError] = useState(null);
    const [isApplying, setIsApplying] = useState(false);
    const [studentApps, setStudentApps] = useState(new Set());
    const [loadingStudentApps, setLoadingStudentApps] = useState(false);
    const [loadingStudents, setLoadingStudents] = useState(false);
    const [loadingMoreStudents, setLoadingMoreStudents] = useState(false);
    const [studentPage, setStudentPage] = useState(1);
    const [hasMoreStudents, setHasMoreStudents] = useState(true);
    const toast = useToast();
    const listEndRef = useRef(null);
    const currentStudentRequestId = useRef(0);

    const handleClose = () => {
        if (isApplying) return;
        onClose();
        setSearch('');
        setDebouncedSearch('');
        setSelectedStudent(null);
        setDocError(null);
        setStudentApps(new Set());
        setStudents([]);
        setStudentPage(1);
        setHasMoreStudents(true);
    };

    const { user } = useSelector((state) => state.auth);
    const role = user?.role;
    const isStudentRole = role === ROLES.STUDENT;
    const currentProgramId = (p?.id || p?._id || p?.course_id)?.toString();
    const alreadyAppliedStudentIds = currentProgramId ? (appliedStudentsByProgram.get(currentProgramId) || new Set()) : new Set();
    const availableStudents = students.filter((s) => !alreadyAppliedStudentIds.has(s?._id?.toString()));

    const loadStudents = useCallback(async (pageToLoad = 1, searchTerm = '', reset = false) => {
        if (!open) return;

        const requestId = ++currentStudentRequestId.current;
        if (reset) {
            setLoadingStudents(true);
        } else {
            setLoadingMoreStudents(true);
        }

        try {
            if (forcedStudentId) {
                const res = await apiClient.get(`/students/${forcedStudentId}`);
                if (currentStudentRequestId.current !== requestId) return;
                const student = res.data?.data;
                const nextStudents = student ? [student] : [];
                setStudents(nextStudents);
                setStudentPage(1);
                setHasMoreStudents(false);
                return;
            }

            if (isStudentRole) {
                const res = await apiClient.get('/students/me');
                if (currentStudentRequestId.current !== requestId) return;
                const student = res.data?.data;
                const nextStudents = student ? [student] : [];
                setStudents(nextStudents);
                setStudentPage(1);
                setHasMoreStudents(false);
                return;
            }

            const params = { page: pageToLoad, limit: STUDENT_PAGE_SIZE };
            if (searchTerm.trim()) {
                params.search = searchTerm.trim();
            }

            const res = await apiClient.get('/students', { params });
            if (currentStudentRequestId.current !== requestId) return;

            const nextBatch = res.data?.data || [];
            const totalPages = res.data?.pagination?.pages || res.data?.pagination?.totalPages || 1;

            setStudents((prev) => reset ? nextBatch : [...prev, ...nextBatch]);
            setStudentPage(pageToLoad);
            setHasMoreStudents(pageToLoad < totalPages);
        } catch (error) {
            if (currentStudentRequestId.current !== requestId) return;
            console.error('Failed to fetch students for Search & Apply modal:', error);
            if (reset) {
                setStudents([]);
                setStudentPage(1);
                setHasMoreStudents(false);
            }
        } finally {
            if (currentStudentRequestId.current === requestId) {
                setLoadingStudents(false);
                setLoadingMoreStudents(false);
            }
        }
    }, [forcedStudentId, isStudentRole, open]);

    const handleStudentSelect = useCallback(async (s) => {
        setDocError(null);
        if (selectedStudent?._id === s._id) {
            setSelectedStudent(null);
            setStudentApps(new Set());
            return;
        }

        setSelectedStudent(s);

        // Fetch student's applications to check for duplicates
        setLoadingStudentApps(true);
        try {
            const res = await apiClient.get(`/applications/student/${s._id}`);
            const apps = res.data?.data?.applications || [];
            const ids = new Set(apps.map(a => a.programId?.toString()));
            setStudentApps(ids);
        } catch (error) {
            console.error('Error fetching student applications:', error);
        } finally {
            setLoadingStudentApps(false);
        }
    }, [selectedStudent?._id]);

    useEffect(() => {
        if (!open) return undefined;
        const timeoutId = window.setTimeout(() => {
            setDebouncedSearch(search.trim());
        }, 300);
        return () => window.clearTimeout(timeoutId);
    }, [search, open]);

    useEffect(() => {
        if (!open) return;
        setSelectedStudent(null);
        setStudentApps(new Set());
        setStudents([]);
        setStudentPage(1);
        setHasMoreStudents(true);
        loadStudents(1, debouncedSearch, true);
    }, [open, debouncedSearch, loadStudents]);

    useEffect(() => {
        if (availableStudents?.length === 1 && !selectedStudent && !loadingStudents && !loadingMoreStudents) {
            handleStudentSelect(availableStudents[0]);
        } else if (isStudentRole && user?._id && availableStudents.length > 0 && !selectedStudent) {
            const currentStudent = availableStudents.find(s => s._id === user._id || s.email === user.email);
            if (currentStudent) {
                handleStudentSelect(currentStudent);
            }
        }
    }, [availableStudents, selectedStudent, loadingStudents, loadingMoreStudents, isStudentRole, user, handleStudentSelect]);

    useEffect(() => {
        if (selectedStudent && alreadyAppliedStudentIds.has(selectedStudent._id?.toString())) {
            setSelectedStudent(null);
            setStudentApps(new Set());
        }
    }, [alreadyAppliedStudentIds, selectedStudent]);

    useEffect(() => {
        if (!open || forcedStudentId || isStudentRole) return undefined;
        const sentinel = listEndRef.current;
        if (!sentinel) return undefined;

        const observer = new IntersectionObserver((entries) => {
            const firstEntry = entries[0];
            if (!firstEntry?.isIntersecting) return;
            if (loadingStudents || loadingMoreStudents || !hasMoreStudents) return;
            loadStudents(studentPage + 1, debouncedSearch, false);
        }, {
            root: sentinel.parentElement,
            rootMargin: '120px',
            threshold: 0.1
        });

        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [open, forcedStudentId, isStudentRole, loadingStudents, loadingMoreStudents, hasMoreStudents, studentPage, debouncedSearch, loadStudents]);

    if (!p) return null;

    const isAlreadyApplied = selectedStudent && studentApps.has(currentProgramId);
    const isLimitReached = selectedStudent && studentApps.size >= 3;

    const handleApply = async () => {
        if (!selectedStudent || isApplying || isAlreadyApplied || isLimitReached) return;

        setIsApplying(true);
        setDocError(null);

        try {
            const snapshot = {
                programName: p.course_name || p.name || p.program_name || 'Selected Program',
                universityName: p.university?.name || 'Unknown University',
                countryName: 'Malaysia',
                level: p.level || 'N/A',
                duration: p.duration || 'N/A',
                category: p.course_category?.name || 'General Category',
                specialization: p.course_specialization?.name || 'General Specialization',
                tuitionFee: p.tution_fee || 'N/A',
                totalFee: p.total_fee || 'N/A',
                totalTuitionFee: p.total_tuition_fee || 'N/A',
                applicationDeadline: p.application_deadline || 'N/A',
                commission: p.commission || 'N/A',
                intake: p.intake || 'N/A'
            };

            await apiClient.post('/applications', {
                studentId: selectedStudent._id,
                programId: p.id || p.course_id,
                programSnapshot: snapshot,
                universityEmail: p.university?.email || null,
                universityCC: p.university?.cc || null,
                notes: 'Applied from Search & Apply portal.'
            });

            const appliedId = p.id || p.course_id;
            toast.success(`Application submitted successfully for ${selectedStudent.firstName} ${selectedStudent.lastName}!`);
            if (onApplySuccess) onApplySuccess(appliedId, selectedStudent._id);
            else handleClose();
        } catch (error) {
            console.error('Apply error:', error);
            const msg = error.response?.data?.message || 'Failed to submit application. Please try again.';
            toast.error(msg);
        } finally {
            setIsApplying(false);
        }
    };

    const uni = p.university?.name || '';
    const course = p.course_name || '';
    const level = p.level || '';
    const intake = p.intake || '';
    const duration = p.duration || '';
    const category = p.course_category?.name || '';
    const specialization = p.course_specialization?.name || '';

    const filtered = availableStudents;

    const isStudentLayout = isStudentRole;
    const isSingleUniversity = import.meta.env.VITE_MULTIPLE_UNIVERSITY === 'false';

    if (isStudentLayout) {
        return (
            <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
                <DialogContent className="w-[calc(100vw-1rem)] sm:w-full max-w-[420px] max-h-[92vh] rounded-2xl p-0 bg-white border border-gray-100 shadow-xl overflow-y-auto">
                    <DialogTitle className="sr-only">Apply for Program</DialogTitle>
                    <DialogDescription className="sr-only">Submit your application.</DialogDescription>

                    {/* Close */}
                    <button onClick={handleClose}
                        className="absolute top-3.5 right-3.5 w-7 h-7 flex items-center justify-center rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors z-10">
                        <X className="w-3.5 h-3.5" />
                    </button>

                    <div className="p-0">
                        {/* University Header Block */}
                        {uni && (
                            <div className="bg-gradient-to-r from-blue-50/80 to-indigo-50/50 px-4 sm:px-6 py-5 border-b border-blue-100/50 flex items-center gap-3.5 mb-2">
                                <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm border border-blue-100">
                                    <Building2 className="w-5 h-5 text-blue-600" />
                                </div>
                                <div>
                                    <p className="text-[11px] font-black tracking-widest text-blue-400 uppercase mb-0.5">University</p>
                                    <p className="text-base font-bold text-gray-800 leading-snug">{uni}</p>
                                </div>
                            </div>
                        )}

                        <div className="px-4 sm:px-6 py-4">
                            {/* Course title */}
                            <h2 className="text-[20px] font-black text-gray-900 leading-tight mb-4">{course}</h2>

                            {/* Pills: level, category, specialization */}
                            <div className="flex flex-wrap gap-2 mb-5">
                                {level && (
                                    <span className="inline-flex items-center gap-1.5 border border-blue-200 text-blue-700 text-[11.5px] font-medium px-3 py-1 rounded-full bg-blue-50">
                                        <GraduationCap className="w-3 h-3" />
                                        {level}
                                    </span>
                                )}
                                {category && (
                                    <span className="inline-flex items-center gap-1.5 border border-green-200 text-green-700 text-[11.5px] font-medium px-3 py-1 rounded-full bg-green-50">
                                        <Layers className="w-3 h-3" />
                                        {category}
                                    </span>
                                )}
                                {specialization && (
                                    <span className="inline-flex items-center gap-1.5 border border-purple-200 text-purple-700 text-[11.5px] font-medium px-3 py-1 rounded-full bg-purple-50">
                                        <Tag className="w-3 h-3" />
                                        {specialization}
                                    </span>
                                )}
                            </div>

                            {/* Divider */}
                            <div className="border-t border-gray-100 mb-4" />

                            {/* Intake & Duration */}
                            <div className="flex flex-col gap-4 mb-6">
                                {intake && (
                                    <div className="flex items-start gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center shrink-0">
                                            <Calendar className="w-4 h-4 text-gray-500" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-1.5">Intakes</p>
                                            <div className="flex flex-wrap gap-1.5">
                                                {intake.split(',').map((m, i) => (
                                                    m.trim() ? (
                                                        <span key={i} className="px-2 py-0.5 bg-white border border-gray-200 rounded text-xs font-bold text-gray-700 shadow-sm">
                                                            {m.trim()}
                                                        </span>
                                                    ) : null
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                )}
                                {duration && (
                                    <div className="flex items-start gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center shrink-0">
                                            <Clock className="w-4 h-4 text-gray-500" />
                                        </div>
                                        <div>
                                            <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-0.5">Duration</p>
                                            <p className="text-sm font-bold text-gray-900">{duration}</p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Error */}
                            {docError && (
                                <div className="mb-4 flex items-start gap-2 text-red-500 text-xs bg-red-50 rounded-lg px-3 py-2.5 border border-red-100">
                                    <X className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                    <span>{docError}</span>
                                </div>
                            )}

                            {/* Apply button */}
                            <button
                                onClick={handleApply}
                                disabled={isApplying || isAlreadyApplied || isLimitReached || !!docError}
                                className={`w-full py-3.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 
                                ${isLimitReached
                                        ? 'bg-red-50 text-red-600 border border-red-200 cursor-not-allowed shadow-sm'
                                        : (isApplying || isAlreadyApplied || docError)
                                            ? 'bg-gray-100 text-gray-400 cursor-not-allowed border border-gray-200 shadow-none'
                                            : 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-200/50 active:scale-[0.98]'
                                    }`}
                            >
                                {isApplying ? <Loader2 className="w-4 h-4 animate-spin" /> : isAlreadyApplied ? <Check className="w-4 h-4" /> : isLimitReached ? <AlertCircle className="w-4 h-4 text-red-500" /> : <ExternalLink className="w-4 h-4" />}
                                {isApplying ? 'Submitting...' : isAlreadyApplied ? 'Already Applied' : isLimitReached ? 'Maximum Limit Reached (3 Apps)' : 'Apply Application'}
                            </button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        );
    }


    return (
        <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
            <DialogContent className={`w-[calc(100vw-1rem)] ${isSingleUniversity ? 'sm:w-[450px] md:w-[500px] max-w-[500px] h-[85vh] md:h-[650px]' : 'sm:w-[95vw] md:w-full max-w-[1000px] h-[95vh] md:h-[560px]'} md:max-h-[90vh] rounded-2xl p-0 border-0 shadow-2xl flex flex-col overflow-hidden`}>
                <DialogTitle className="sr-only">Apply for Program</DialogTitle>
                <DialogDescription className="sr-only">Select a student to apply for the chosen program.</DialogDescription>
                <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">

                    {/* ── LEFT — Program Details (blue gradient, ~42%) */}
                    {!isSingleUniversity && (
                        <div className="relative shrink-0 md:w-[40%] lg:w-[42%] bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 flex flex-col px-4 sm:px-6 py-5 md:py-8 overflow-y-auto max-h-[40vh] md:max-h-none border-b md:border-b-0 md:border-r border-indigo-900/40">
                            {/* Decorative blobs */}
                            <div className="absolute -bottom-12 -right-12 w-48 h-48 rounded-full bg-white/5 pointer-events-none" />
                            <div className="absolute -top-8 -left-8 w-32 h-32 rounded-full bg-white/5 pointer-events-none" />
                            <div className="absolute top-1/2 right-0 w-16 h-16 rounded-full bg-indigo-400/20 pointer-events-none" />

                            {/* Close button (Mobile only; top right of screen) */}
                            <button onClick={handleClose}
                                className="absolute top-3 right-3 w-7 h-7 flex items-center justify-center rounded-full bg-white/20 hover:bg-white/30 text-white transition-all z-10 md:hidden">
                                <X className="w-3.5 h-3.5" />
                            </button>

                            {/* Tag */}
                            <p className="text-[11px] font-black uppercase tracking-widest text-blue-200 mb-2 mt-1 md:mt-0">Apply for Program</p>

                            {/* Course name — forced white via inline style */}
                            <h2 className="text-[17px] md:text-[19px] font-black leading-snug pr-8 md:pr-0 mb-4 line-clamp-3" style={{ color: '#ffffff' }}>{course}</h2>

                            {/* Detail cards — all full-width rows, no grid overflow */}
                            <div className="flex flex-col gap-2 overflow-y-auto" style={{ scrollbarWidth: 'none' }}>
                                {/* University */}
                                {uni && (
                                    <div className="flex items-center gap-3 bg-white/10 backdrop-blur-sm rounded-xl px-4 py-2.5 border border-white/10">
                                        <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                                            <Building2 className="w-3.5 h-3.5 text-white" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-blue-200 mb-0.5">University</p>
                                            <p className="text-[13px] md:text-sm font-bold leading-snug line-clamp-1" style={{ color: '#fff' }}>{uni}</p>
                                        </div>
                                    </div>
                                )}
                                {/* Level */}
                                {level && (
                                    <div className="flex items-center gap-3 bg-white/10 backdrop-blur-sm rounded-xl px-4 py-2.5 border border-white/10">
                                        <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                                            <GraduationCap className="w-3.5 h-3.5 text-white" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-blue-200 mb-0.5">Degree</p>
                                            <p className="text-[13px] md:text-sm font-bold truncate" style={{ color: '#fff' }}>{level}</p>
                                        </div>
                                    </div>
                                )}
                                {/* Category */}
                                {category && (
                                    <div className="flex items-center gap-3 bg-white/10 backdrop-blur-sm rounded-xl px-4 py-2.5 border border-white/10">
                                        <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                                            <Layers className="w-3.5 h-3.5 text-white" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-blue-200 mb-0.5">Category</p>
                                            <p className="text-[13px] md:text-sm font-bold leading-snug line-clamp-1" style={{ color: '#fff' }}>{category}</p>
                                        </div>
                                    </div>
                                )}
                                {/* Specialization */}
                                {specialization && (
                                    <div className="flex items-center gap-3 bg-white/10 backdrop-blur-sm rounded-xl px-4 py-2.5 border border-white/10">
                                        <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                                            <Tag className="w-3.5 h-3.5 text-white" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-blue-200 mb-0.5">Specialization</p>
                                            <p className="text-[13px] md:text-sm font-bold leading-snug line-clamp-1" style={{ color: '#fff' }}>{specialization}</p>
                                        </div>
                                    </div>
                                )}
                                {/* Duration + Intake in a row */}
                                <div className="grid grid-cols-2 gap-2">
                                    {duration && (
                                        <div className="flex items-center gap-2 bg-white/10 backdrop-blur-sm rounded-xl px-3 py-2.5 border border-white/10">
                                            <div className="w-6 h-6 rounded-md bg-white/20 flex items-center justify-center shrink-0 hidden sm:flex">
                                                <Clock className="w-3 h-3 text-white" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-[10px] font-black uppercase tracking-widest text-blue-200 mb-0.5">Duration</p>
                                                <p className="text-[12px] md:text-sm font-bold truncate" style={{ color: '#fff' }}>{duration}</p>
                                            </div>
                                        </div>
                                    )}
                                    {intake && (
                                        <div className="flex items-center gap-2 bg-white/10 backdrop-blur-sm rounded-xl px-3 py-2.5 border border-white/10">
                                            <div className="w-6 h-6 rounded-md bg-white/20 flex items-center justify-center shrink-0 hidden sm:flex">
                                                <Calendar className="w-3 h-3 text-white" />
                                            </div>
                                            <div className="min-w-0 overflow-hidden">
                                                <p className="text-[10px] font-black uppercase tracking-widest text-blue-200 mb-0.5">Intake</p>
                                                <p className="text-[12px] md:text-[13px] font-bold leading-tight line-clamp-1 truncate" style={{ color: '#fff' }}>{intake}</p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ── RIGHT — Student Selection (~58%) — NO outer scroll */}
                    <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-white relative">

                        {/* Close button (Desktop only; top right of modal) */}
                        <button onClick={handleClose}
                            className={`absolute top-4 right-4 w-7 h-7 ${isSingleUniversity ? 'flex' : 'hidden md:flex'} items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 transition-all z-10`}>
                            <X className="w-3.5 h-3.5" />
                        </button>

                        {availableStudents?.length === 1 ? (
                            <div className="p-4 sm:p-7 pt-7 md:pt-10 shrink-0 bg-blue-50/30 flex-1 flex flex-col items-center justify-center border-b border-gray-100">
                                <div className="w-16 h-16 bg-blue-100/50 rounded-full flex items-center justify-center mb-4 text-blue-500 shadow-sm border border-blue-100">
                                    <User className="w-8 h-8 opacity-80" />
                                </div>
                                <h3 className="text-lg font-black text-gray-800 text-center mb-1">Applying for Student</h3>
                                <p className="text-sm text-gray-500 text-center px-4 leading-relaxed">
                                    {isSingleUniversity 
                                        ? "Please review the details before submitting the application." 
                                        : "Please review the program details across before submitting the application."}
                                </p>
                            </div>
                        ) : (
                            <>
                                {/* Static header: title + search */}
                                <div className="px-4 sm:px-7 pt-5 pb-3 md:pb-4 shrink-0 border-b border-gray-100">
                                    <p className="text-sm font-bold text-gray-800 mb-3 pr-8 md:pr-0">Select a student</p>
                                    <div className="relative">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                        <input
                                            type="text"
                                            value={search}
                                            onChange={(e) => setSearch(e.target.value)}
                                            placeholder="Search name, ID or email..."
                                            autoFocus
                                            className="w-full pl-9 pr-4 py-2.5 border-2 border-gray-200 rounded-xl text-sm font-medium text-gray-700 bg-gray-50 focus:outline-none focus:border-blue-400 focus:bg-white transition-all"
                                        />
                                    </div>
                                </div>

                                {/* Only this section scrolls */}
                                <div className="flex-1 overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
                                    {loadingStudents ? (
                                        <div className="flex items-center justify-center gap-2 text-sm text-gray-400 py-16">
                                            <Loader2 className="w-4 h-4 animate-spin" /> Loading students...
                                        </div>
                                    ) : filtered.length === 0 ? (
                                        <div className="text-center py-12 text-sm text-gray-400 font-medium">
                                            {availableStudents.length === 0 ? 'All listed students have already applied for this course' : 'No students found'}
                                        </div>
                                    ) : filtered.map((s) => {
                                        const isSel = selectedStudent?._id === s._id;
                                        return (
                                            <div key={s._id} onClick={() => handleStudentSelect(s)}
                                                className={`flex items-center gap-3 px-4 sm:px-6 py-3.5 border-b border-gray-50 cursor-pointer transition-all
                                                    ${isSel ? 'bg-blue-50' : 'hover:bg-gray-50'}`}>
                                                {/* Avatar */}
                                                <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-black shrink-0 transition-all
                                                    ${isSel ? 'bg-blue-600 text-white shadow-md shadow-blue-200' : 'bg-gray-100 text-gray-500'}`}>
                                                    {(s.firstName?.[0] || '?').toUpperCase()}
                                                </div>
                                                {/* Info */}
                                                <div className="flex-1 min-w-0">
                                                    <p className={`text-[13px] md:text-sm font-bold truncate ${isSel ? 'text-blue-800' : 'text-gray-800'}`}>
                                                        {s.uniqueId && <span className="text-gray-400 font-black mr-1">[{s.uniqueId}]</span>}
                                                        {s.firstName} {s.lastName}
                                                    </p>
                                                    {s.email && <p className={`text-[11px] md:text-xs truncate mt-[1px] ${isSel ? 'text-blue-500' : 'text-gray-500'}`}>{s.email}</p>}
                                                </div>
                                                {/* Check */}
                                                {isSel && (
                                                    <div className="w-5 h-5 bg-blue-600 rounded-full flex items-center justify-center shrink-0 shadow-sm">
                                                        <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 10 8"><path d="M1 4l3 3 5-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}

                                    {!loadingStudents && (
                                        <div ref={listEndRef} className="py-4">
                                            {loadingMoreStudents ? (
                                                <div className="flex items-center justify-center gap-2 text-xs text-gray-400">
                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading more students...
                                                </div>
                                            ) : hasMoreStudents ? (
                                                <div className="text-center text-[11px] font-medium text-gray-300">Scroll to load more</div>
                                            ) : (
                                                <div className="text-center text-[11px] font-medium text-gray-300">All students loaded</div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </>
                        )}

                        {/* Selected badge and Apply button — pinned at bottom, never scrolls */}
                        {selectedStudent && (
                            <div className="px-4 sm:px-6 py-4 shrink-0 border-t border-gray-100 bg-white">
                                <div className="flex items-center gap-2.5 md:gap-3 bg-blue-50 border border-blue-100 rounded-xl px-3 md:px-4 py-2.5 md:py-3 mb-3 md:mb-4">
                                    <div className="w-7 h-7 md:w-8 md:h-8 bg-blue-600 rounded-full flex items-center justify-center text-white text-[10px] md:text-xs font-black shrink-0">
                                        {(selectedStudent.firstName?.[0] || '?').toUpperCase()}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-[12px] md:text-sm font-bold text-blue-800 truncate">
                                            {selectedStudent.uniqueId && <span className="text-blue-400 mr-1">[{selectedStudent.uniqueId}]</span>}
                                            {selectedStudent.firstName} {selectedStudent.lastName}
                                        </p>
                                    </div>
                                    <span className="text-[9px] md:text-[10px] font-black uppercase tracking-widest text-blue-400 bg-white px-2 py-1 rounded-md">Selected</span>
                                </div>

                                {docError && (
                                    <div className="mb-3 md:mb-4 p-2.5 md:p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2 text-red-700 text-xs font-medium shadow-sm transition-all animate-in fade-in slide-in-from-bottom-2">
                                        <div className="mt-0.5 shrink-0">
                                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                            </svg>
                                        </div>
                                        <span>{docError}</span>
                                    </div>
                                )}

                                <button
                                    onClick={handleApply}
                                    disabled={!selectedStudent || isApplying || isAlreadyApplied || isLimitReached || !!docError}
                                    className={`w-full flex items-center justify-center gap-2 py-3 md:py-3.5 text-sm font-bold rounded-xl transition-all shadow-lg shadow-blue-200 
                                        ${(!selectedStudent || isApplying || isAlreadyApplied || isLimitReached || docError)
                                            ? 'bg-gray-100 text-gray-400 cursor-not-allowed shadow-none border border-gray-200'
                                            : 'bg-blue-600 text-white hover:bg-blue-700'}`}
                                >
                                    {isApplying && <Loader2 className="w-4 h-4 animate-spin" />}
                                    {isApplying ? (
                                        <>Submitting Application...</>
                                    ) : isAlreadyApplied ? (
                                        <>Already Applied</>
                                    ) : isLimitReached ? (
                                        <><AlertCircle className="w-4 h-4 text-red-500" /> <span className="text-red-500">Max Limit Reached</span></>
                                    ) : (
                                        <>Proceed Application</>
                                    )}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};


const Pagination = ({ currentPage, lastPage, onPageChange, loading }) => {
    const pages = [];
    const delta = 2;
    const left = Math.max(2, currentPage - delta);
    const right = Math.min(lastPage - 1, currentPage + delta);

    pages.push(1);
    if (left > 2) pages.push('...');
    for (let i = left; i <= right; i++) pages.push(i);
    if (right < lastPage - 1) pages.push('...');
    if (lastPage > 1) pages.push(lastPage);

    return (
        <div className="flex items-center justify-center flex-wrap gap-2 pt-4">
            <button
                onClick={() => onPageChange(currentPage - 1)}
                disabled={currentPage === 1 || loading}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-gray-200 bg-white text-sm font-bold text-gray-600 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
                ← Prev
            </button>
            {pages.map((p, i) =>
                p === '...' ? (
                    <span key={`el-${i}`} className="px-2 text-gray-400 font-bold select-none">…</span>
                ) : (
                    <button
                        key={p}
                        onClick={() => onPageChange(p)}
                        disabled={loading}
                        className={`w-9 h-9 rounded-xl text-sm font-bold transition-all disabled:opacity-60 ${p === currentPage
                            ? 'bg-blue-600 text-white shadow-lg shadow-blue-100'
                            : 'border border-gray-200 bg-white text-gray-600 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700'
                            }`}
                    >
                        {p}
                    </button>
                )
            )}
            <button
                onClick={() => onPageChange(currentPage + 1)}
                disabled={currentPage === lastPage || loading}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-gray-200 bg-white text-sm font-bold text-gray-600 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
                Next →
            </button>
        </div>
    );
};

export default SearchAndApply;
