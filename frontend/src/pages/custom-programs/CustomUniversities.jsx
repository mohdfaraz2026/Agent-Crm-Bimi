import React, { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { Plus, Pencil, Trash2, X, Check, Building2, RefreshCw, Search, ChevronDown, RotateCcw } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import apiClient from '../../services/apiClient';
import { useToast } from '../../components/ui/toast';
import { useLocation } from 'react-router-dom';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../../components/ui/alert-dialog";

const CustomUniversities = () => {
    const location = useLocation();
    const isTrashView = location.pathname.includes('/custom-programs/universities/trash');
    const { success, error: showError } = useToast();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [deleteDialog, setDeleteDialog] = useState({ open: false, id: null, name: '' });
    const [restoreDialog, setRestoreDialog] = useState({ open: false, id: null, name: '' });
    const [permanentDeleteDialog, setPermanentDeleteDialog] = useState({ open: false, id: null, name: '' });
    const [form, setForm] = useState({ university_name: '', country: '', city: '', state: '', institute_type: '', university_email: '', university_email_cc: '' });
    const [editId, setEditId] = useState(null);
    const [showForm, setShowForm] = useState(false);

    // Country suggestions
    const [countries, setCountries] = useState([]);
    const [showCountrySuggestions, setShowCountrySuggestions] = useState(false);
    const [countrySearch, setCountrySearch] = useState('');
    const countryRef = useRef(null);
    
    const [searchQuery, setSearchQuery] = useState('');

    const loadItems = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiClient.get(
                isTrashView ? '/custom-programs/universities/trash' : '/custom-programs/universities'
            );
            setItems(res.data?.data || []);
        } catch {
            showError('Failed to load universities');
        } finally {
            setLoading(false);
        }
    }, [showError, isTrashView]);

    const filteredItems = items.filter(u => 
        u.university_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.country?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.city?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const loadCountries = useCallback(async () => {
        try {
            const enableExternalApi = import.meta.env.VITE_ENABLE_EXTERNAL_API !== 'false';

            const requests = [apiClient.get('/custom-programs/countries')];
            if (enableExternalApi) {
                requests.unshift(axios.get('https://admin.educationmalaysia.in/api/search-and-apply/countries'));
            }

            if (enableExternalApi) {
                const [externalRes, customRes] = await Promise.allSettled(requests);
                const externalNames = externalRes.status === 'fulfilled'
                    ? (externalRes.value.data?.data || []).map(c => c.name).filter(Boolean)
                    : [];
                const customNames = customRes.status === 'fulfilled'
                    ? (customRes.value.data?.data || []).filter(Boolean)
                    : [];
                const merged = [...new Map(
                    [...externalNames, ...customNames]
                        .filter(n => typeof n === 'string' && n.trim())
                        .map(n => [n.toLowerCase(), n])
                ).values()].sort((a, b) => a.localeCompare(b));
                setCountries(merged);
            } else {
                // Only custom countries
                const customRes = await apiClient.get('/custom-programs/countries');
                const customNames = (customRes.data?.data || []).filter(Boolean);
                setCountries([...customNames].sort((a, b) => a.localeCompare(b)));
            }
        } catch {
            // Ignore country source failures and keep form usable.
        }
    }, []);

    useEffect(() => {
        loadItems();
        loadCountries();
    }, [loadItems, loadCountries]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (countryRef.current && !countryRef.current.contains(event.target)) {
                setShowCountrySuggestions(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const resetForm = () => {
        setForm({ university_name: '', country: '', city: '', state: '', institute_type: '', university_email: '', university_email_cc: '' });
        setEditId(null);
        setShowForm(false);
        setCountrySearch('');
    };

    const handleEdit = (u) => {
        setForm({
            university_name: u.university_name,
            country: u.country || '',
            city: u.city || '',
            state: u.state || '',
            institute_type: u.institute_type || '',
            university_email: u.university_email || '',
            university_email_cc: u.university_email_cc || '',
        });
        setCountrySearch(u.country || '');
        setEditId(u._id);
        setShowForm(true);
    };

    const handleSave = async () => {
        if (!form.university_name?.trim() || !form.country?.trim()) {
            return showError('University name and country are required');
        }
        setSaving(true);
        try {
            if (editId) {
                await apiClient.put(`/custom-programs/universities/${editId}`, form);
                success('University updated');
            } else {
                await apiClient.post('/custom-programs/universities', form);
                success('University created');
            }
            resetForm();
            loadItems();
        } catch (e) {
            showError(e.response?.data?.message || 'Failed to save university');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        setSaving(true);
        try {
            await apiClient.delete(`/custom-programs/universities/${deleteDialog.id}`);
            success('University deleted');
            setDeleteDialog({ open: false, id: null, name: '' });
            loadItems();
        } catch {
            showError('Failed to delete university');
        } finally {
            setSaving(false);
        }
    };

    const handleRestore = async () => {
        setSaving(true);
        try {
            await apiClient.put(`/custom-programs/universities/${restoreDialog.id}/restore`);
            success('University restored');
            setRestoreDialog({ open: false, id: null, name: '' });
            loadItems();
        } catch (e) {
            showError(e.response?.data?.message || 'Failed to restore university');
        } finally {
            setSaving(false);
        }
    };

    const handlePermanentDelete = async () => {
        setSaving(true);
        try {
            await apiClient.delete(`/custom-programs/universities/${permanentDeleteDialog.id}/permanent`);
            success('University permanently deleted');
            setPermanentDeleteDialog({ open: false, id: null, name: '' });
            loadItems();
        } catch (e) {
            showError(e.response?.data?.message || 'Failed to permanently delete university');
        } finally {
            setSaving(false);
        }
    };

    // countries is now a flat string[] (merged external + custom)
    const filteredCountriesList = countries.filter(name =>
        name.toLowerCase().includes(countrySearch.toLowerCase())
    );

    return (
        <div className="p-4 sm:p-6 max-w-[1400px] mx-auto space-y-6 pb-20">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Custom Programs', link: '/custom-programs/programs' },
                    { label: 'Manage Universities', link: '/custom-programs/universities' },
                    ...(isTrashView ? [{ label: 'Trash' }] : []),
                ]}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">{isTrashView ? 'University Trash' : 'Custom Universities'}</h1>
                    <p className="text-sm text-gray-500 mt-1">
                        {isTrashView
                            ? 'Restore or permanently delete removed universities.'
                            : 'Add and manage universities that are not available in the external API.'}
                    </p>
                </div>
                {!isTrashView && (
                    <button
                        onClick={() => { if (showForm) resetForm(); else setShowForm(true); }}
                        className="flex w-full sm:w-auto items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 transition-colors shadow-sm"
                    >
                        {showForm ? <X size={18} /> : <Plus size={18} />}
                        {showForm ? 'Cancel' : 'Add University'}
                    </button>
                )}
            </div>

            {/* Filter Bar */}
            <div className="bg-white border border-gray-200 rounded-xl p-3 shadow-sm flex flex-col md:flex-row md:items-center gap-3">
                <div className="flex items-center gap-2 px-1 text-gray-400 font-bold text-sm md:border-r md:pr-4 border-gray-100 shrink-0 uppercase tracking-widest text-[11px]">
                    <Search size={16} /> Filters
                </div>
                <div className="flex-1 max-w-sm">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                        <input
                            className="w-full bg-gray-50 border border-gray-200 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all font-medium text-gray-700"
                            placeholder="Search universities, country, city..."
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                        />
                    </div>
                </div>
            </div>

            {!isTrashView && showForm && (
                <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-6 shadow-sm space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-top-4 duration-300">
                    <div className="flex items-center gap-4 pb-5 border-b border-gray-100">
                        <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600 shrink-0 shadow-sm border border-blue-100/50">
                            <Building2 size={22} strokeWidth={2.5} />
                        </div>
                        <div>
                            <h2 className="text-[17px] font-black text-gray-900 tracking-tight">
                                {editId ? 'Edit University' : 'Register New University'}
                            </h2>
                            <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mt-0.5">
                                {editId ? 'Update institutional record' : 'Add a new institution to your database'}
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                        <div className="md:col-span-2 lg:col-span-1">
                            <label className="text-xs font-bold text-gray-700 mb-1.5 block uppercase tracking-wider">University Name *</label>
                            <input
                                className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium focus:bg-white"
                                value={form.university_name}
                                onChange={e => setForm(f => ({ ...f, university_name: e.target.value }))}
                                placeholder="Enter full university name"
                            />
                        </div>

                        <div className="relative" ref={countryRef}>
                            <label className="text-xs font-bold text-gray-700 mb-1.5 block uppercase tracking-wider">Country *</label>
                            <div className="relative">
                                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                                <input
                                    className="w-full border border-gray-300 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium focus:bg-white"
                                    value={countrySearch}
                                    onChange={e => {
                                        setCountrySearch(e.target.value);
                                        setForm(f => ({ ...f, country: e.target.value }));
                                        setShowCountrySuggestions(true);
                                    }}
                                    onFocus={() => setShowCountrySuggestions(true)}
                                    placeholder="Search country..."
                                />
                                <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                            </div>
                            {showCountrySuggestions && filteredCountriesList.length > 0 && (
                                <div className="absolute z-50 w-full mt-1.5 bg-white border border-gray-200 rounded-xl shadow-xl max-h-60 overflow-y-auto py-2">
                                    {filteredCountriesList.map(name => (
                                        <button
                                            key={name}
                                            className="w-full px-4 py-2.5 text-left text-sm hover:bg-blue-50 hover:text-blue-700 transition-colors flex items-center gap-3"
                                            onClick={() => {
                                                setForm(f => ({ ...f, country: name }));
                                                setCountrySearch(name);
                                                setShowCountrySuggestions(false);
                                            }}
                                        >
                                            <span className="font-medium">{name}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Other fields */}
                        {[
                            { key: 'state', label: 'State / Province' },
                            { key: 'city', label: 'City' },
                            { key: 'institute_type', label: 'Institute Type', placeholder: 'e.g. Public, Private' },
                            { key: 'university_email', label: 'University Email', type: 'email' },
                            { key: 'university_email_cc', label: 'CC Email (Optional)', type: 'email' },
                        ].map(({ key, label, placeholder, type = 'text' }) => (
                            <div key={key}>
                                <label className="text-xs font-bold text-gray-700 mb-1.5 block uppercase tracking-wider">{label}</label>
                                <input
                                    type={type}
                                    className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium focus:bg-white"
                                    value={form[key]}
                                    onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                                    placeholder={placeholder || `Enter ${label.toLowerCase()}`}
                                />
                            </div>
                        ))}
                    </div>

                    <div className="flex gap-3 pt-4 border-t border-gray-100 italic text-xs text-gray-400 font-medium">
                        * Required fields
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-4 border-t border-gray-100">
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
                            {saving ? 'Saving...' : (editId ? 'Update University' : 'Create University')}
                        </button>
                    </div>
                </div>
            )}

            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-3">
                        <RefreshCw size={32} className="animate-spin text-blue-500" />
                        <p className="text-sm font-medium text-gray-500">Loading universities...</p>
                    </div>
                ) : filteredItems.length === 0 ? (
                    <div className="py-20 text-center px-4">
                        <div className="bg-gray-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Building2 size={32} className="text-gray-300" />
                        </div>
                        <h3 className="text-lg font-bold text-gray-800">No Universities Found</h3>
                        <p className="text-sm text-gray-500 mt-1 max-w-xs mx-auto">Try adjusting your filters or search query.</p>
                    </div>
                ) : (
                    <>
                        {/* Mobile view */}
                        <div className="md:hidden grid grid-cols-1 gap-4 p-4 bg-gray-50/30">
                            {filteredItems.map(u => (
                                <div key={u._id} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow relative">
                                    <div className="pr-16 mb-2">
                                        <div className="font-bold text-[15px] leading-tight text-gray-900 border-b border-gray-100 pb-2 mb-2">{u.university_name}</div>
                                        <div className="font-bold text-blue-700 text-sm">{u.country}</div>
                                        <div className="text-xs text-gray-500 mt-1">
                                            {[u.city, u.state].filter(Boolean).join(', ') || 'No specific location'}
                                        </div>
                                    </div>
                                    
                                    <span className="absolute top-4 right-4 px-2 py-1 bg-gray-100 text-gray-600 focus:outline-none rounded-md text-[9px] font-black uppercase tracking-widest shrink-0 border border-gray-200 shadow-sm">
                                        {u.institute_type || 'Custom'}
                                    </span>
                                    
                                    {(u.university_email || u.university_email_cc) && (
                                        <div className="text-xs text-gray-600 bg-blue-50/50 p-2.5 rounded-lg border border-blue-100/50 mt-3 relative">
                                            {u.university_email && <div className="font-medium text-gray-800 flex items-center gap-1.5"><span className="text-[10px] uppercase font-black tracking-widest text-blue-400">EMAIL</span> {u.university_email}</div>}
                                            {u.university_email_cc && <div className="text-[11px] text-gray-500 mt-1.5 pt-1.5 border-t border-blue-100/50">CC: {u.university_email_cc}</div>}
                                        </div>
                                    )}

                                    <div className="flex gap-2 pt-3 mt-3 border-t border-gray-100">
                                        <button
                                            onClick={() => {
                                                if (isTrashView) {
                                                    setRestoreDialog({ open: true, id: u._id, name: u.university_name });
                                                    return;
                                                }
                                                handleEdit(u);
                                            }}
                                            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold rounded-lg transition-colors border ${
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
                                                    setPermanentDeleteDialog({ open: true, id: u._id, name: u.university_name });
                                                    return;
                                                }
                                                setDeleteDialog({ open: true, id: u._id, name: u.university_name });
                                            }}
                                            className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors border border-red-100"
                                        >
                                            <Trash2 size={14} /> {isTrashView ? 'Delete Permanently' : 'Delete'}
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Desktop view */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-gray-50/50 border-b border-gray-100 text-gray-600">
                                    <tr>
                                        <th className="px-6 py-5 text-left font-bold uppercase tracking-wider text-[11px]">University</th>
                                        <th className="px-6 py-5 text-left font-bold uppercase tracking-wider text-[11px]">Location</th>
                                        <th className="px-6 py-5 text-left font-bold uppercase tracking-wider text-[11px]">Contact</th>
                                        <th className="px-6 py-5 text-left font-bold uppercase tracking-wider text-[11px]">Type</th>
                                        <th className="px-6 py-5 text-center font-bold uppercase tracking-wider text-[11px]">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {filteredItems.map(u => (
                                        <tr key={u._id} className="hover:bg-blue-50/30 transition-colors group">
                                            <td className="px-6 py-5">
                                                <div className="font-bold text-gray-900 group-hover:text-blue-600 transition-colors">{u.university_name}</div>
                                            </td>
                                            <td className="px-6 py-5">
                                                <div className="flex items-center gap-1.5 font-medium text-gray-700">{u.country}</div>
                                                <div className="text-xs text-gray-400 mt-0.5">{[u.city, u.state].filter(Boolean).join(', ')}</div>
                                            </td>
                                            <td className="px-6 py-5">
                                                <div className="text-gray-700 font-medium">{u.university_email || '—'}</div>
                                                {u.university_email_cc && <div className="text-[10px] text-gray-400">CC: {u.university_email_cc}</div>}
                                            </td>
                                            <td className="px-6 py-5">
                                                <span className="px-2.5 py-1 bg-gray-100 text-gray-600 rounded-full text-[10px] font-bold uppercase tracking-tighter">
                                                    {u.institute_type || 'Custom'}
                                                </span>
                                            </td>
                                            <td className="px-6 py-5">
                                                <div className="flex justify-center gap-3">
                                                    <button
                                                        onClick={() => {
                                                            if (isTrashView) {
                                                                setRestoreDialog({ open: true, id: u._id, name: u.university_name });
                                                                return;
                                                            }
                                                            handleEdit(u);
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
                                                                setPermanentDeleteDialog({ open: true, id: u._id, name: u.university_name });
                                                                return;
                                                            }
                                                            setDeleteDialog({ open: true, id: u._id, name: u.university_name });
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
                            Delete University?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-sm text-gray-500 text-center mt-2 px-4 leading-relaxed">
                            Are you sure you want to delete <span className="font-bold text-gray-800">{deleteDialog.name}</span>?
                            <br /><span className="mt-2 block text-red-500 font-medium">This will permanently delete this university and linked programs.</span>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="grid grid-cols-2 gap-4 mt-8 sm:justify-center">
                        <AlertDialogCancel
                            disabled={saving}
                            className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                            Cancel
                        </AlertDialogCancel>
                        <button
                            onClick={handleDelete}
                            disabled={saving}
                            className="w-full px-4 py-3 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 disabled:opacity-60 transition-colors shadow-lg shadow-red-100 flex items-center justify-center gap-2"
                        >
                            {saving ? <RefreshCw size={16} className="animate-spin" /> : 'Yes, Delete'}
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
                            Restore University?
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
                            Delete University Permanently?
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

export default CustomUniversities;
