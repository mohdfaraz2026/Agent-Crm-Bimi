import React, { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import { Plus, Pencil, Trash2, X, Check, BookOpen, RefreshCw, Filter, RotateCcw } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import apiClient from '../../services/apiClient';
import { useToast } from '../../components/ui/toast';
import { useLocation } from 'react-router-dom';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../../components/ui/alert-dialog";

const normalizeLevelValue = (value) => {
    if (typeof value === 'string') return value.trim();
    if (typeof value?.level === 'string') return value.level.trim();
    if (typeof value?.name === 'string') return value.name.trim();
    if (typeof value?.label === 'string') return value.label.trim();
    if (typeof value?.value === 'string') return value.value.trim();
    return '';
};

const CustomPrograms = () => {
    const location = useLocation();
    const isTrashView = location.pathname.includes('/custom-programs/programs/trash');
    const { success, error: showError } = useToast();
    const [items, setItems] = useState([]);
    const [localUniversities, setLocalUniversities] = useState([]);
    const [apiUniversities, setApiUniversities] = useState([]);
    const [localCategories, setLocalCategories] = useState([]);
    const [apiCategories, setApiCategories] = useState([]);
    const [filteredApiCategories, setFilteredApiCategories] = useState([]);
    const [localSpecializations, setLocalSpecializations] = useState([]);
    const [filteredApiSpecializations, setFilteredApiSpecializations] = useState([]);

    const [levels, setLevels] = useState([]);
    const [, setLoadingData] = useState(false);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [deleteDialog, setDeleteDialog] = useState({ open: false, id: null, name: '' });
    const [restoreDialog, setRestoreDialog] = useState({ open: false, id: null, name: '' });
    const [permanentDeleteDialog, setPermanentDeleteDialog] = useState({ open: false, id: null, name: '' });
    const [form, setForm] = useState({
        country: '',
        university_id: '', university_type: 'custom',
        course_category_id: '', category_type: 'custom',
        specialization_id: '', specialization_type: 'custom',
        course_name: '', level: '', intake: '', study_mode: 'Full Time',
        duration: '', application_deadline: '', tuition_fee: '',
        total_fee: '', total_tuition_fee: '', commission: '', status: 'active'
    });
    const [editId, setEditId] = useState(null);
    const [showForm, setShowForm] = useState(false);
    const [filters, setFilters] = useState({ country: '', university_id: '', category_id: '', specialization_id: '' });

    // Extract unique countries from universities
    const uniqueCountries = useMemo(() => {
        const cSet = new Set();
        localUniversities.forEach(u => u.country && cSet.add(u.country));
        apiUniversities.forEach(u => u.country && cSet.add(u.country));
        return Array.from(cSet).sort();
    }, [localUniversities, apiUniversities]);

    // Local filtering for table display
    const filteredItems = useMemo(() => {
        return items.filter(p => {
            const matchCountry = !filters.country || p.university_id?.country === filters.country;
            // university_id is handled by the backend API query parameters. Wait, the API call already uses `filters`. 
            // Let's modify the API call to avoid mixing client/server filtering oddly, or just do it all client-side here
            // since we load all active programs anyway for Search. But wait, loadItems uses `filters` state!
            // Let's check `loadItems` - it passes `filters` directly.
            return matchCountry;
        });
    }, [items, filters.country]);

    // Compute cascaded filter options based on CURRENT loaded `items` (which represents all actual programs)
    const availableFilterCategories = useMemo(() => {
        const catMap = new Map();
        filteredItems.forEach(p => {
            if (p.course_category_id) catMap.set(p.course_category_id._id || p.course_category_id, p.course_category_id.category_name);
        });
        return Array.from(catMap.entries()).map(([id, name]) => ({ id, name }));
    }, [filteredItems]);

    const availableFilterSpecializations = useMemo(() => {
        const specMap = new Map();
        filteredItems.forEach(p => {
            if (!filters.category_id || (p.course_category_id?._id === filters.category_id || p.course_category_id === filters.category_id)) {
                if (p.specialization_id) specMap.set(p.specialization_id._id || p.specialization_id, p.specialization_id.specialization_name);
            }
        });
        return Array.from(specMap.entries()).map(([id, name]) => ({ id, name }));
    }, [filteredItems, filters.category_id]);

    const levelOptions = useMemo(() => {
        const levelMap = new Map();
        levels.forEach((entry) => {
            const level = normalizeLevelValue(entry);
            if (!level) return;

            const normalizedKey = level.toLowerCase();
            if (!levelMap.has(normalizedKey)) {
                levelMap.set(normalizedKey, level);
            }
        });

        return Array.from(levelMap.values());
    }, [levels]);

    const loadItems = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiClient.get(
                isTrashView ? '/custom-programs/programs/trash' : '/custom-programs/programs',
                { params: filters }
            );
            setItems(res.data?.data || []);
        } catch {
            showError('Failed to load programs');
        } finally {
            setLoading(false);
        }
    }, [filters, showError, isTrashView]);

    const loadData = useCallback(async () => {
        setLoadingData(true);
        try {
            const enableExternalApi = import.meta.env.VITE_ENABLE_EXTERNAL_API !== 'false';
            const searchApiBaseUrl = import.meta.env.VITE_SEARCH_API_URL || 'https://admin.educationmalaysia.in/api';
            
            const promises = [
                apiClient.get('/custom-programs/universities'),
                apiClient.get('/custom-programs/categories'),
                axios.get(`${searchApiBaseUrl}/multiple-search-and-apply/levels`, { params: { website: 'MYS' } }),
            ];

            if (enableExternalApi) {
                promises.push(axios.get(`${searchApiBaseUrl}/search-and-apply/universities`, { params: { website: 'MYS' } }));
                promises.push(axios.get(`${searchApiBaseUrl}/multiple-search-and-apply/categories`, { params: { website: 'MYS' } }));
            }

            const results = await Promise.allSettled(promises);
            
            // Extract Local Data (always first 2)
            setLocalUniversities(results[0].status === 'fulfilled' ? results[0].value.data?.data || [] : []);
            setLocalCategories(results[1].status === 'fulfilled' ? results[1].value.data?.data || [] : []);
            setLevels(results[2].status === 'fulfilled' ? results[2].value.data?.data || [] : []);

            if (enableExternalApi) {
                // api unis: results[3]
                setApiUniversities(results[3].status === 'fulfilled' ? (results[3].value.data?.data || []).map(u => ({ _id: u.id, university_name: u.name, country: 'MYS', isExternal: true })) : []);
                // api cats: results[4]
                const allApiCats = results[4].status === 'fulfilled' ? (results[4].value.data?.data || []).map(c => ({ _id: c.id, category_name: c.name, isExternal: true })) : [];
                setApiCategories(allApiCats);
                setFilteredApiCategories(allApiCats);
            } else {
                setApiUniversities([]);
                setApiCategories([]);
                setFilteredApiCategories([]);
            }
        } catch {
            // Keep form usable even if auxiliary lookup endpoints fail.
        } finally {
            setLoadingData(false);
        }
    }, []);

    const loadSpecializations = useCallback(async (catId, refType, loadCountry, univId) => {
        if (!catId) {
            setLocalSpecializations([]);
            setFilteredApiSpecializations([]);
            return;
        }
        try {
            if (refType === 'custom') {
                const res = await apiClient.get('/custom-programs/specializations', { params: { category_id: catId } });
                setLocalSpecializations(res.data?.data || []);
                setFilteredApiSpecializations([]);
            } else {
                const enableExternalApi = import.meta.env.VITE_ENABLE_EXTERNAL_API !== 'false';
                if (!enableExternalApi) return;
                
                const res = await axios.get('https://admin.educationmalaysia.in/api/multiple-search-and-apply/specializations', {
                    params: { website: loadCountry || 'MYS', category_id: catId, university_id: univId }
                });
                setFilteredApiSpecializations((res.data?.data || []).map(s => ({ _id: s.id, specialization_name: s.name, isExternal: true })));
                setLocalSpecializations([]);
            }
        } catch {
            setLocalSpecializations([]);
            setFilteredApiSpecializations([]);
        }
    }, []);

    const loadCategoriesForUniversity = useCallback(async (univId, refType, loadCountry) => {
        if (!univId) {
            setFilteredApiCategories(apiCategories);
            return;
        }
        if (refType === 'external') {
            const enableExternalApi = import.meta.env.VITE_ENABLE_EXTERNAL_API !== 'false';
            if (!enableExternalApi) return;
            
            try {
                const res = await axios.get('https://admin.educationmalaysia.in/api/multiple-search-and-apply/categories', { params: { website: loadCountry || 'MYS', university_id: univId } });
                setFilteredApiCategories((res.data?.data || []).map(c => ({ _id: c.id, category_name: c.name, isExternal: true })));
            } catch {
                setFilteredApiCategories([]);
            }
        } else {
            setFilteredApiCategories([]);
        }
    }, [apiCategories]);

    useEffect(() => { loadItems(); }, [loadItems]);
    useEffect(() => { loadData(); }, [loadData]);
    useEffect(() => { loadCategoriesForUniversity(form.university_id, form.university_type, form.country); }, [form.university_id, form.university_type, form.country, loadCategoriesForUniversity]);
    useEffect(() => { loadSpecializations(form.course_category_id, form.category_type, form.country, form.university_id); }, [form.course_category_id, form.category_type, form.country, form.university_id, loadSpecializations]);

    const handleSave = async () => {
        if (!form.course_name?.trim() || !form.university_id) {
            return showError('Course name and University are required');
        }
        setSaving(true);
        try {
            if (editId) {
                await apiClient.put(`/custom-programs/programs/${editId}`, form);
                success('Program updated');
            } else {
                await apiClient.post('/custom-programs/programs', form);
                success('Program created');
            }
            resetForm();
            loadItems();
        } catch (e) {
            showError(e.response?.data?.message || 'Failed to save program');
        } finally {
            setSaving(false);
        }
    };

    const resetForm = () => {
        setForm({
            country: '',
            university_id: '', university_type: 'custom',
            course_category_id: '', category_type: 'custom',
            specialization_id: '', specialization_type: 'custom',
            course_name: '', level: '', intake: '', study_mode: 'Full Time',
            duration: '', application_deadline: '', tuition_fee: '',
            total_fee: '', total_tuition_fee: '', commission: '', status: 'active'
        });
        setEditId(null);
        setShowForm(false);
    };

    const handleEdit = (p) => {
        setForm({
            country: p.university_id?.country || '',
            university_id: p.university_id?._id || p.university_id || '',
            university_type: p.university_type || 'custom',
            course_category_id: p.course_category_id?._id || p.course_category_id || '',
            category_type: p.category_type || 'custom',
            specialization_id: p.specialization_id?._id || p.specialization_id || '',
            specialization_type: p.specialization_type || 'custom',
            course_name: p.course_name,
            level: p.level || '',
            intake: p.intake || '',
            study_mode: p.study_mode || 'Full Time',
            duration: p.duration || '',
            application_deadline: p.application_deadline || '',
            tuition_fee: p.tuition_fee || '',
            total_fee: p.total_fee || '',
            total_tuition_fee: p.total_tuition_fee || '',
            commission: p.commission || '',
            status: p.status || 'active'
        });
        setEditId(p._id);
        setShowForm(true);
    };

    const handleDelete = async () => {
        setSaving(true);
        try {
            await apiClient.delete(`/custom-programs/programs/${deleteDialog.id}`);
            success('Program deleted');
            setDeleteDialog({ open: false, id: null, name: '' });
            loadItems();
        } catch {
            showError('Failed to delete program');
        } finally {
            setSaving(false);
        }
    };

    const handleRestore = async () => {
        setSaving(true);
        try {
            await apiClient.put(`/custom-programs/programs/${restoreDialog.id}/restore`);
            success('Program restored');
            setRestoreDialog({ open: false, id: null, name: '' });
            loadItems();
        } catch (e) {
            showError(e.response?.data?.message || 'Failed to restore program');
        } finally {
            setSaving(false);
        }
    };

    const handlePermanentDelete = async () => {
        setSaving(true);
        try {
            await apiClient.delete(`/custom-programs/programs/${permanentDeleteDialog.id}/permanent`);
            success('Program permanently deleted');
            setPermanentDeleteDialog({ open: false, id: null, name: '' });
            loadItems();
        } catch (e) {
            showError(e.response?.data?.message || 'Failed to permanently delete program');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="p-4 sm:p-6 max-w-[1400px] mx-auto space-y-6 pb-20">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Custom Programs', link: '/custom-programs/programs' },
                    { label: 'Manage Programs', link: '/custom-programs/programs' },
                    ...(isTrashView ? [{ label: 'Trash' }] : []),
                ]}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">{isTrashView ? 'Program Trash' : 'Custom Course Programs'}</h1>
                    <p className="text-sm text-gray-500 mt-1">
                        {isTrashView
                            ? 'Restore or permanently delete removed programs.'
                            : 'Manage all custom courses and their requirements here.'}
                    </p>
                </div>
                {!isTrashView && (
                    <button
                        onClick={() => { if (showForm) resetForm(); else setShowForm(true); }}
                        className="flex w-full sm:w-auto items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 transition-colors shadow-sm"
                    >
                        {showForm ? <X size={18} /> : <Plus size={18} />}
                        {showForm ? 'Cancel' : 'Add Program'}
                    </button>
                )}
            </div>

            {/* Filter Bar */}
            <div className="bg-white border border-gray-200 rounded-xl p-3 shadow-sm flex flex-col md:flex-row md:items-center gap-3">
                <div className="flex items-center gap-2 px-1 text-gray-400 font-bold text-sm md:border-r md:pr-4 border-gray-100 shrink-0 uppercase tracking-widest text-[11px]">
                    <Filter size={16} /> Filters
                </div>
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <select
                        className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all font-medium text-gray-700"
                        value={filters.country}
                        onChange={e => setFilters(f => ({ ...f, country: e.target.value, university_id: '', category_id: '', specialization_id: '' }))}
                    >
                        <option value="">All Countries</option>
                        {uniqueCountries.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <select
                        className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all font-medium text-gray-700"
                        value={filters.university_id}
                        onChange={e => setFilters(f => ({ ...f, university_id: e.target.value, category_id: '', specialization_id: '' }))}
                    >
                        <option value="">All Universities</option>
                        <optgroup label="Custom Universities">
                            {localUniversities
                                .filter(u => !filters.country || u.country === filters.country)
                                .map(u => <option key={u._id} value={u._id}>{u.university_name}</option>)}
                        </optgroup>
                    </select>
                    <select
                        className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all font-medium text-gray-700"
                        value={filters.category_id}
                        onChange={e => setFilters(f => ({ ...f, category_id: e.target.value, specialization_id: '' }))}
                    >
                        <option value="">All Categories</option>
                        {availableFilterCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    <select
                        className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all font-medium text-gray-700"
                        value={filters.specialization_id}
                        onChange={e => setFilters(f => ({ ...f, specialization_id: e.target.value }))}
                    >
                        <option value="">All Specializations</option>
                        {availableFilterSpecializations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                </div>
            </div>

            {!isTrashView && showForm && (
                <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-6 shadow-sm space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-top-4 duration-300">
                    <div className="flex items-center gap-4 pb-5 border-b border-gray-100">
                        <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600 shrink-0 shadow-sm border border-blue-100/50">
                            <BookOpen size={22} strokeWidth={2.5} />
                        </div>
                        <div>
                            <h2 className="text-[17px] font-black text-gray-900 tracking-tight">
                                {editId ? 'Edit Program' : 'Create New Program'}
                            </h2>
                            <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mt-0.5">
                                {editId ? 'Modify existing course details' : 'Configure a new educational offering'}
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        <div className="space-y-4 lg:col-span-3 pb-4 border-b border-gray-50">
                            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-widest">Base Information</h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                                <div>
                                    <label className="text-xs font-bold text-gray-700 mb-1.5 block uppercase">Country</label>
                                    <select
                                        className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 bg-gray-50 focus:bg-white"
                                        value={form.country}
                                        onChange={e => setForm(f => ({
                                            ...f, country: e.target.value,
                                            university_id: '',
                                            course_category_id: '',
                                            specialization_id: ''
                                        }))}
                                    >
                                        <option value="">Any Country</option>
                                        {uniqueCountries.map(c => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-700 mb-1.5 block uppercase">University *</label>
                                    <select
                                        className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 bg-gray-50 focus:bg-white"
                                        value={form.university_id}
                                        onChange={e => {
                                            const val = e.target.value;
                                            const isExt = e.target.options[e.target.selectedIndex].dataset.type === 'external';
                                            setForm(f => ({
                                                ...f,
                                                university_id: val,
                                                university_type: isExt ? 'external' : 'custom',
                                                course_category_id: '',
                                                specialization_id: ''
                                            }));
                                        }}
                                        disabled={!form.country && uniqueCountries.length > 0}
                                    >
                                        <option value="">Select University</option>
                                        <optgroup label="Custom (Local)">
                                            {localUniversities
                                                .filter(u => !form.country || u.country === form.country)
                                                .map(u => (
                                                    <option key={u._id} value={u._id} data-type="custom">{u.university_name} ({u.country})</option>
                                                ))}
                                        </optgroup>
                                        {(import.meta.env.VITE_ENABLE_EXTERNAL_API !== 'false' && apiUniversities.length > 0) && (
                                            <optgroup label="System (External API)">
                                                {apiUniversities
                                                    .filter(u => !form.country || u.country === form.country)
                                                    .map(u => (
                                                        <option key={u._id} value={u._id} data-type="external">{u.university_name} (MYS)</option>
                                                    ))}
                                            </optgroup>
                                        )}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-700 mb-1.5 block uppercase">Course Category</label>
                                    <select
                                        className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 bg-gray-50 focus:bg-white"
                                        value={form.course_category_id}
                                        onChange={e => {
                                            const val = e.target.value;
                                            const isExt = e.target.options[e.target.selectedIndex].dataset.type === 'external';
                                            setForm(f => ({
                                                ...f,
                                                course_category_id: val,
                                                category_type: isExt ? 'external' : 'custom',
                                                specialization_id: '',
                                                specialization_type: 'custom'
                                            }));
                                        }}
                                        disabled={!form.university_id}
                                    >
                                        <option value="">Select Category</option>
                                        <optgroup label="Custom (Local)">
                                            {localCategories
                                                .filter(() => form.university_type === 'custom' || !form.university_id)
                                                .map(c => (
                                                    <option key={c._id} value={c._id} data-type="custom">{c.category_name}</option>
                                                ))}
                                        </optgroup>
                                        {(import.meta.env.VITE_ENABLE_EXTERNAL_API !== 'false' && filteredApiCategories.length > 0) && (
                                            <optgroup label="System (External)">
                                                {filteredApiCategories.map(c => (
                                                    <option key={c._id} value={c._id} data-type="external">{c.category_name}</option>
                                                ))}
                                            </optgroup>
                                        )}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-700 mb-1.5 block uppercase">Specialization</label>
                                    <select
                                        className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 bg-gray-50 focus:bg-white"
                                        value={form.specialization_id}
                                        onChange={e => {
                                            const val = e.target.value;
                                            const isExt = e.target.options[e.target.selectedIndex].dataset.type === 'external';
                                            setForm(f => ({ ...f, specialization_id: val, specialization_type: isExt ? 'external' : 'custom' }));
                                        }}
                                        disabled={!form.course_category_id}
                                    >
                                        <option value="">Select Specialization</option>
                                        <optgroup label="Custom (Local)">
                                            {localSpecializations.map(s => (
                                                <option key={s._id} value={s._id} data-type="custom">{s.specialization_name}</option>
                                            ))}
                                        </optgroup>
                                        {(import.meta.env.VITE_ENABLE_EXTERNAL_API !== 'false' && filteredApiSpecializations.length > 0) && (
                                            <optgroup label="System (External)">
                                                {filteredApiSpecializations.map(s => (
                                                    <option key={s._id} value={s._id} data-type="external">{s.specialization_name}</option>
                                                ))}
                                            </optgroup>
                                        )}
                                    </select>
                                </div>
                            </div>
                        </div>

                        <div className="md:col-span-2">
                            <label className="text-xs font-bold text-gray-700 mb-1.5 block uppercase tracking-wider">Course / Program Name *</label>
                            <input
                                className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all focus:bg-white"
                                value={form.course_name}
                                onChange={e => setForm(f => ({ ...f, course_name: e.target.value }))}
                                placeholder="e.g. Bachelor of Science in Information Technology"
                            />
                        </div>

                        <div>
                            <label className="text-xs font-bold text-gray-700 mb-1.5 block uppercase tracking-wider">Study Level *</label>
                            <select
                                className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all bg-gray-50 focus:bg-white"
                                value={form.level}
                                onChange={e => setForm(f => ({ ...f, level: e.target.value }))}
                            >
                                <option value="">Select Level</option>
                                {levelOptions.map((level) => (
                                    <option key={level} value={level}>{level}</option>
                                ))}
                            </select>
                        </div>

                        {[
                            { key: 'intake', label: 'Intake(s)', placeholder: 'e.g. Sept, Jan' },
                            { key: 'study_mode', label: 'Study Mode', placeholder: 'e.g. Full Time, Part Time' },
                            { key: 'duration', label: 'Duration', placeholder: 'e.g. 3 Years' },
                            { key: 'application_deadline', label: 'App Deadline', placeholder: 'e.g. 15 June 2024' },
                            { key: 'commission', label: 'Commission Note', placeholder: 'e.g. 10% on tuition' },
                        ].map(({ key, label, placeholder }) => (
                            <div key={key}>
                                <label className="text-xs font-bold text-gray-700 mb-1.5 block uppercase tracking-wider">{label}</label>
                                <input
                                    className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all focus:bg-white"
                                    value={form[key]}
                                    onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                                    placeholder={placeholder}
                                />
                            </div>
                        ))}

                        <div className="space-y-4 lg:col-span-3 mt-4 pt-4 border-t border-gray-50">
                            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-widest">Fees & Financials</h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                                {[
                                    { key: 'tuition_fee', label: 'Annual Tuition Fee' },
                                    { key: 'total_tuition_fee', label: 'Total Tuition Fee' },
                                    { key: 'total_fee', label: 'Approx Total Expenses' },
                                ].map(({ key, label }) => (
                                    <div key={key}>
                                        <label className="text-xs font-bold text-gray-700 mb-1.5 block uppercase">{label}</label>
                                        <input
                                            className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all focus:bg-white"
                                            value={form[key]}
                                            onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                                            placeholder="e.g. $15,000 / £12,000"
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row justify-between sm:items-center pt-8 border-t border-gray-100 gap-6">
                        <div className="bg-blue-50/50 px-4 py-3 rounded-xl border border-blue-100/50 w-full sm:w-auto">
                            <label className="flex items-center gap-3 cursor-pointer">
                                <div className="relative flex items-center">
                                    <input
                                        type="checkbox"
                                        checked={form.status === 'active'}
                                        onChange={e => setForm(f => ({ ...f, status: e.target.checked ? 'active' : 'inactive' }))}
                                        className="w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 transition-all"
                                    />
                                </div>
                                <div>
                                    <span className="text-sm font-bold text-gray-800 block">Active Status</span>
                                    <span className="text-xs text-gray-500">Visible to agents in Search & Apply</span>
                                </div>
                            </label>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                            <button
                                onClick={resetForm}
                                className="w-full sm:w-auto px-6 py-2.5 border border-gray-300 text-gray-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-colors text-center"
                            >
                                Discard
                            </button>
                            <button
                                onClick={handleSave}
                                disabled={saving}
                                className="w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 disabled:opacity-60 transition-all shadow-lg shadow-blue-100"
                            >
                                {saving ? <RefreshCw size={18} className="animate-spin" /> : <Check size={18} />}
                                {saving ? 'Saving...' : (editId ? 'Update Program' : 'Publish Program')}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-3">
                        <RefreshCw size={32} className="animate-spin text-blue-500" />
                        <p className="text-sm font-medium text-gray-500">Syncing programs...</p>
                    </div>
                ) : filteredItems.length === 0 ? (
                    <div className="py-20 text-center px-4">
                        <div className="bg-gray-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                            <BookOpen size={32} className="text-gray-300" />
                        </div>
                        <h3 className="text-lg font-bold text-gray-800">No Programs Found</h3>
                        <p className="text-sm text-gray-500 mt-1">Try adjusting your filters or create a new program.</p>
                    </div>
                ) : (
                    <>
                        {/* Mobile View */}
                        <div className="md:hidden grid grid-cols-1 gap-4 p-4 bg-gray-50/30">
                            {filteredItems.map(p => (
                                <div key={p._id} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow relative">
                                    <div className="absolute top-4 right-4">
                                        {p.status === 'active' 
                                            ? <span className="px-2 py-1 bg-green-50 text-green-700 rounded-md text-[9px] font-black uppercase tracking-widest border border-green-200 shadow-sm shadow-green-100">Active</span> 
                                            : <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded-md text-[9px] font-black uppercase tracking-widest border border-gray-200 shadow-sm shadow-gray-100">Inactive</span>}
                                    </div>
                                    
                                    <div className="pr-16 mb-3 border-b border-gray-100 pb-3">
                                        <div className="font-bold text-[15px] leading-tight text-gray-900 mb-1.5">{p.course_name}</div>
                                        <div className="flex items-center gap-2 text-[11px] mb-2.5">
                                            <span className="bg-blue-50 border border-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-bold uppercase tracking-wide">{p.level}</span>
                                            <span className="text-gray-500 flex items-center gap-1 font-medium">• {p.duration}</span>
                                        </div>
                                        <div className="text-[13px] font-bold text-gray-700 bg-white inline-flex mb-1">
                                            {p.university_id?.university_name || '—'}
                                            <span className="text-gray-400 font-bold ml-1.5">({p.university_id?.country})</span>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 mb-4">
                                        <div>
                                            <div className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-0.5">Category</div>
                                            <div className="text-xs font-bold text-gray-800 line-clamp-2 leading-tight" title={p.course_category_id?.category_name}>{p.course_category_id?.category_name || '—'}</div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-0.5">Specialization</div>
                                            <div className="text-xs font-bold text-gray-800 line-clamp-2 leading-tight" title={p.specialization_id?.specialization_name}>{p.specialization_id?.specialization_name || '—'}</div>
                                        </div>
                                    </div>

                                    <div className="bg-blue-50/50 rounded-lg border border-blue-100/50 p-2.5 grid grid-cols-2 gap-3 mb-4">
                                        <div>
                                            <div className="text-[10px] font-black uppercase tracking-widest text-blue-400 mb-0.5">Intake</div>
                                            <div className="text-xs font-bold text-gray-800 truncate">{p.intake || '—'}</div>
                                            {p.application_deadline && <div className="text-[10px] text-red-500 font-bold mt-1.5 border-t border-blue-100/50 pt-1.5 truncate">Due: {p.application_deadline}</div>}
                                        </div>
                                        <div>
                                            <div className="text-[10px] font-black uppercase tracking-widest text-blue-400 mb-0.5">Tuition Fee</div>
                                            <div className="text-xs font-bold text-gray-800 truncate">{p.tuition_fee || '—'}</div>
                                        </div>
                                    </div>

                                    <div className="flex gap-2 pt-3 border-t border-gray-100 mt-2">
                                        <button
                                            onClick={() => {
                                                if (isTrashView) {
                                                    setRestoreDialog({ open: true, id: p._id, name: p.course_name });
                                                    return;
                                                }
                                                handleEdit(p);
                                            }}
                                            className={`flex-1 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 border transition-colors ${
                                                isTrashView
                                                    ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-100'
                                                    : 'text-blue-700 bg-blue-50 hover:bg-blue-100 border-blue-100'
                                            }`}
                                        >
                                            {isTrashView ? <RotateCcw size={14} /> : <Pencil size={14} />}
                                            {isTrashView ? 'Restore' : 'Edit'}
                                        </button>
                                        <button
                                            onClick={() => {
                                                if (isTrashView) {
                                                    setPermanentDeleteDialog({ open: true, id: p._id, name: p.course_name });
                                                    return;
                                                }
                                                setDeleteDialog({ open: true, id: p._id, name: p.course_name });
                                            }}
                                            className="flex-1 py-2 text-xs font-bold text-red-700 bg-red-50 rounded-lg flex items-center justify-center gap-1.5 border border-red-100 hover:bg-red-100 transition-colors"
                                        >
                                            <Trash2 size={14} /> {isTrashView ? 'Delete Permanently' : 'Delete'}
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Desktop View */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-gray-50/50 border-b border-gray-100 text-gray-600">
                                    <tr>
                                        <th className="px-6 py-5 text-left font-bold uppercase tracking-wider text-[11px]">Program Detail</th>
                                        <th className="px-6 py-5 text-left font-bold uppercase tracking-wider text-[11px]">University</th>
                                        <th className="px-6 py-5 text-left font-bold uppercase tracking-wider text-[11px]">Category</th>
                                        <th className="px-6 py-5 text-left font-bold uppercase tracking-wider text-[11px]">Intake / Deadlines</th>
                                        <th className="px-6 py-5 text-left font-bold uppercase tracking-wider text-[11px]">Fees</th>
                                        <th className="px-6 py-5 text-center font-bold uppercase tracking-wider text-[11px]">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {filteredItems.map(p => (
                                        <tr key={p._id} className="hover:bg-blue-50/30 transition-colors group">
                                            <td className="px-6 py-5">
                                                <div className="flex items-center gap-2 mb-1">
                                                    {p.status === 'active' ? (
                                                        <span className="w-1.5 h-1.5 rounded-full bg-green-500 shadow-sm shadow-green-200"></span>
                                                    ) : (
                                                        <span className="w-1.5 h-1.5 rounded-full bg-gray-300"></span>
                                                    )}
                                                    <div className="font-bold text-gray-900 group-hover:text-blue-600 transition-colors">{p.course_name}</div>
                                                </div>
                                                <div className="flex items-center gap-2 text-[11px]">
                                                    <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">{p.level}</span>
                                                    <span className="text-gray-400 font-medium">• {p.duration}</span>
                                                </div>
                                            </td>
                                            <td className="px-6 py-5">
                                                <div className="text-gray-800 font-bold">{p.university_id?.university_name || '—'}</div>
                                                <div className="text-xs text-gray-400 mt-0.5 font-bold uppercase tracking-wide">{p.university_id?.country}</div>
                                            </td>
                                            <td className="px-6 py-5">
                                                <div className="text-gray-700 font-bold leading-tight">{p.specialization_id?.specialization_name || p.course_category_id?.category_name || '—'}</div>
                                                {p.specialization_id && <div className="text-[10.5px] font-semibold text-gray-400 mt-0.5">{p.course_category_id?.category_name}</div>}
                                            </td>
                                            <td className="px-6 py-5">
                                                <div className="text-gray-700 font-bold">{p.intake || '—'}</div>
                                                {p.application_deadline && <div className="text-[10px] text-red-500 font-bold mt-1 uppercase tracking-wide">Deadline: {p.application_deadline}</div>}
                                            </td>
                                            <td className="px-6 py-5">
                                                <div className="text-gray-900 font-bold">{p.tuition_fee || '—'}</div>
                                            </td>
                                            <td className="px-6 py-5">
                                                <div className="flex justify-center gap-3">
                                                    <button
                                                        onClick={() => {
                                                            if (isTrashView) {
                                                                setRestoreDialog({ open: true, id: p._id, name: p.course_name });
                                                                return;
                                                            }
                                                            handleEdit(p);
                                                        }}
                                                        className={`p-2 rounded-xl transition-colors shadow-sm bg-white border ${
                                                            isTrashView
                                                                ? 'text-emerald-600 hover:bg-emerald-100 border-emerald-50'
                                                                : 'text-blue-600 hover:bg-blue-100 border-blue-50'
                                                        }`}
                                                        title={isTrashView ? 'Restore' : 'Edit'}
                                                    >
                                                        {isTrashView ? <RotateCcw size={16} /> : <Pencil size={16} />}
                                                    </button>
                                                    <button
                                                        onClick={() => {
                                                            if (isTrashView) {
                                                                setPermanentDeleteDialog({ open: true, id: p._id, name: p.course_name });
                                                                return;
                                                            }
                                                            setDeleteDialog({ open: true, id: p._id, name: p.course_name });
                                                        }}
                                                        className="p-2 text-red-600 hover:bg-red-100 rounded-xl transition-colors shadow-sm bg-white border border-red-50"
                                                        title={isTrashView ? 'Delete Permanently' : 'Delete'}
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </div>

            {/* Delete Dialog */}
            <AlertDialog
                open={deleteDialog.open}
                onOpenChange={(open) => !open && setDeleteDialog({ open: false, id: null, name: '' })}
            >
                <AlertDialogContent className="rounded-2xl max-w-md">
                    <AlertDialogHeader>
                        <div className="bg-red-50 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6 text-red-600">
                            <Trash2 size={32} />
                        </div>
                        <AlertDialogTitle className="text-xl font-bold text-gray-900 text-center">
                            Delete Program?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-sm text-gray-500 text-center mt-2 px-4 leading-relaxed">
                            Are you sure you want to delete <span className="font-bold text-gray-800">{deleteDialog.name}</span>?
                            <br /><span className="mt-2 block">This will permanently delete the program from your custom listing.</span>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="grid grid-cols-2 gap-4 mt-8 sm:justify-center">
                        <AlertDialogCancel
                            className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                            Cancel
                        </AlertDialogCancel>
                        <button
                            onClick={handleDelete}
                            disabled={saving}
                            className="w-full px-4 py-3 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 disabled:opacity-60 transition-colors shadow-lg shadow-red-100 flex items-center justify-center gap-2"
                        >
                            {saving ? <RefreshCw size={16} className="animate-spin" /> : 'Confirm'}
                        </button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog
                open={restoreDialog.open}
                onOpenChange={(open) => !open && setRestoreDialog({ open: false, id: null, name: '' })}
            >
                <AlertDialogContent className="rounded-2xl max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl font-bold text-gray-900 text-center">
                            Restore Program?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-sm text-gray-500 text-center mt-2 px-4 leading-relaxed">
                            Are you sure you want to restore <span className="font-bold text-gray-800">{restoreDialog.name}</span>?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="grid grid-cols-2 gap-4 mt-8 sm:justify-center">
                        <AlertDialogCancel className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors">
                            Cancel
                        </AlertDialogCancel>
                        <button
                            onClick={handleRestore}
                            disabled={saving}
                            className="w-full px-4 py-3 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 disabled:opacity-60 transition-colors shadow-lg shadow-emerald-100 flex items-center justify-center gap-2"
                        >
                            {saving ? <RefreshCw size={16} className="animate-spin" /> : 'Restore'}
                        </button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog
                open={permanentDeleteDialog.open}
                onOpenChange={(open) => !open && setPermanentDeleteDialog({ open: false, id: null, name: '' })}
            >
                <AlertDialogContent className="rounded-2xl max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl font-bold text-gray-900 text-center">
                            Delete Program Permanently?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-sm text-gray-500 text-center mt-2 px-4 leading-relaxed">
                            Are you sure you want to permanently delete <span className="font-bold text-gray-800">{permanentDeleteDialog.name}</span>?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="grid grid-cols-2 gap-4 mt-8 sm:justify-center">
                        <AlertDialogCancel className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors">
                            Cancel
                        </AlertDialogCancel>
                        <button
                            onClick={handlePermanentDelete}
                            disabled={saving}
                            className="w-full px-4 py-3 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 disabled:opacity-60 transition-colors shadow-lg shadow-red-100 flex items-center justify-center gap-2"
                        >
                            {saving ? <RefreshCw size={16} className="animate-spin" /> : 'Delete Permanently'}
                        </button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default CustomPrograms;
