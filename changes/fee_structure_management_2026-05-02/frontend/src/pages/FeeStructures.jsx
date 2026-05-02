import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Settings, Search, Globe, FileText, CheckCircle, AlertCircle, Trash2, Edit2, Loader2, X, Save } from 'lucide-react';
import PageHeader from '../components/layout/PageHeader';
import SearchableSelect from '../components/ui/SearchableSelect';
import apiClient from '../services/apiClient';
import { useToast } from '../components/ui/toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';

const FeeStructures = () => {
    const navigate = useNavigate();
    const { success, showError } = useToast();
    
    const [managedUniversities, setManagedUniversities] = useState([]);
    const [allFees, setAllFees] = useState([]);
    const [loading, setLoading] = useState(false);
    const [countries, setCountries] = useState([]);
    
    // Filters
    const [filterUniversity, setFilterUniversity] = useState('');
    const [filterCountry, setFilterCountry] = useState('');

    // Edit Modal State
    const [editModal, setEditModal] = useState({ open: false, data: null });
    const [isSaving, setIsSaving] = useState(false);

    const fetchData = async () => {
        setLoading(true);
        try {
            const [unisRes, feesRes, countriesRes] = await Promise.all([
                apiClient.get('/fee-structures/universities'),
                apiClient.get('/fee-structures/all'),
                apiClient.get('/fee-structures/countries')
            ]);
            setManagedUniversities(unisRes.data?.data || []);
            setAllFees(feesRes.data?.data || []);
            setCountries(countriesRes.data?.data.map(c => ({ label: c, value: c })) || []);
        } catch (err) {
            showError('Failed to load fee structures');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    // Merge Managed Universities with their Fee Status
    const universityGroups = useMemo(() => {
        return managedUniversities.map(uni => {
            const uniFees = allFees.filter(f => f.university_id === uni.university_id);
            return {
                ...uni,
                hasB2B: uniFees.some(f => f.type === 'b2b' && f.is_current),
                hasB2C: uniFees.some(f => f.type === 'b2c' && f.is_current),
            };
        }).filter(uni => {
            const matchesUniversity = !filterUniversity || uni.university_id === filterUniversity;
            const matchesCountry = !filterCountry || uni.country === filterCountry;
            return matchesUniversity && matchesCountry;
        });
    }, [managedUniversities, allFees, filterUniversity, filterCountry]);

    const universityOptions = useMemo(() => {
        return managedUniversities
            .filter(u => !filterCountry || u.country === filterCountry)
            .map(u => ({ label: u.name, value: u.university_id }))
            .sort((a, b) => a.label.localeCompare(b.label));
    }, [managedUniversities, filterCountry]);

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to remove this university from fee management? This will also delete its fee documents.')) return;
        try {
            await apiClient.delete(`/fee-structures/universities/${id}`);
            success('University removed successfully');
            fetchData();
        } catch (err) {
            showError('Failed to remove university');
        }
    };

    const handleUpdate = async () => {
        if (!editModal.data.name || !editModal.data.country) return;
        setIsSaving(true);
        try {
            await apiClient.patch(`/fee-structures/universities/${editModal.data._id}`, {
                name: editModal.data.name,
                country: editModal.data.country
            });
            success('University updated successfully');
            setEditModal({ open: false, data: null });
            fetchData();
        } catch (err) {
            showError('Failed to update university');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="p-4 sm:p-6 max-w-[1400px] mx-auto space-y-6 pb-20">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Financial', link: '#' },
                    { label: 'Fee Structures', link: '/fee-structures' },
                ]}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Fee Structures</h1>
                    <p className="text-sm text-gray-500 mt-1">Manage B2B and B2C fee documents for your selected universities.</p>
                </div>
                <button 
                    onClick={() => navigate('/fee-structures/create')}
                    className="flex items-center justify-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-5 py-2.5 rounded-xl text-sm font-bold transition-all shadow-sm"
                >
                    <Plus size={18} /> Add University
                </button>
            </div>

            {/* Filters Bar */}
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row gap-4 items-end">
                <div className="w-full md:w-1/4 space-y-1.5">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">Filter by Country</label>
                    <SearchableSelect
                        options={[{ label: 'All Countries', value: '' }, ...countries]}
                        value={filterCountry}
                        onChange={(val) => {
                            setFilterCountry(val);
                            setFilterUniversity('');
                        }}
                        placeholder="All Countries"
                        triggerClassName="!bg-gray-50/50"
                    />
                </div>

                <div className="w-full md:w-1/3 space-y-1.5">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">Filter by University</label>
                    <SearchableSelect
                        options={[{ label: 'All Universities', value: '' }, ...universityOptions]}
                        value={filterUniversity}
                        onChange={setFilterUniversity}
                        placeholder="All Universities"
                        triggerClassName="!bg-gray-50/50"
                    />
                </div>

                <div className="flex-1 flex justify-end">
                    <button 
                        onClick={() => { setFilterUniversity(''); setFilterCountry(''); }}
                        className="text-xs font-bold text-primary-600 hover:text-primary-700 px-4 py-2"
                    >
                        Reset Filters
                    </button>
                </div>
            </div>

            {/* Main Table */}
            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-gray-50/80 border-b border-gray-100">
                                <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">University & Country</th>
                                <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">Status</th>
                                <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {universityGroups.length > 0 ? (
                                universityGroups.map((group) => (
                                    <tr key={group._id} className="hover:bg-gray-50/30 transition-colors group">
                                        <td className="px-6 py-4">
                                            <div className="flex flex-col">
                                                <span className="font-bold text-gray-900 text-sm">{group.name}</span>
                                                <span className="text-[11px] text-gray-500 flex items-center gap-1 mt-0.5">
                                                    <Globe size={10} /> {group.country}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex justify-center gap-3">
                                                <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border ${group.hasB2C ? 'bg-sky-50 text-sky-600 border-sky-100' : 'bg-gray-50 text-gray-400 border-gray-100'}`}>
                                                    {group.hasB2C ? <CheckCircle size={10} /> : <AlertCircle size={10} />}
                                                    B2C Fee
                                                </div>
                                                <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border ${group.hasB2B ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-gray-50 text-gray-400 border-gray-100'}`}>
                                                    {group.hasB2B ? <CheckCircle size={10} /> : <AlertCircle size={10} />}
                                                    B2B Fee
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <div className="flex justify-end gap-2">
                                                <button 
                                                    onClick={() => navigate(`/fee-structures/manage/${group.university_id}`, { state: { universityName: group.name, universityCountry: group.country } })}
                                                    className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all shadow-sm shadow-primary-600/20 active:scale-[0.98] cursor-pointer"
                                                >
                                                    <Settings size={12} /> Manage
                                                </button>
                                                <button 
                                                    onClick={() => setEditModal({ open: true, data: { ...group } })}
                                                    className="p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-all"
                                                    title="Edit Name/Country"
                                                >
                                                    <Edit2 size={14} />
                                                </button>
                                                <button 
                                                    onClick={() => handleDelete(group._id)}
                                                    className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                                    title="Remove University"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="3" className="px-6 py-20 text-center">
                                        <div className="flex flex-col items-center gap-2 text-gray-400">
                                            <FileText size={40} className="opacity-20" />
                                            <p className="text-sm font-medium italic">{loading ? 'Fetching...' : 'No universities managed yet.'}</p>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Edit Modal */}
            <Dialog open={editModal.open} onOpenChange={(val) => !val && setEditModal({ open: false, data: null })}>
                <DialogContent className="sm:max-w-[425px] bg-white rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="text-xl font-bold">Edit Managed University</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest">University Name</label>
                            <input 
                                type="text"
                                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                                value={editModal.data?.name || ''}
                                onChange={(e) => setEditModal({ ...editModal, data: { ...editModal.data, name: e.target.value } })}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest">Country</label>
                            <input 
                                type="text"
                                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                                value={editModal.data?.country || ''}
                                onChange={(e) => setEditModal({ ...editModal, data: { ...editModal.data, country: e.target.value } })}
                            />
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <button 
                            onClick={() => setEditModal({ open: false, data: null })}
                            className="px-4 py-2 text-sm font-bold text-gray-500 hover:text-gray-700"
                        >
                            Cancel
                        </button>
                        <button 
                            onClick={handleUpdate}
                            disabled={isSaving}
                            className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-6 py-2 rounded-xl text-sm font-bold transition-all shadow-sm"
                        >
                            {isSaving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                            Save Changes
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default FeeStructures;
