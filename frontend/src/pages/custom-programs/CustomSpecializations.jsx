import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Pencil, Trash2, X, Check, Tag, RefreshCw } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import apiClient from '../../services/apiClient';
import { useToast } from '../../components/ui/toast';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../../components/ui/alert-dialog";

const CustomSpecializations = () => {
    const { success, error: showError } = useToast();
    const [items, setItems] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [deleteDialog, setDeleteDialog] = useState({ open: false, id: null, name: '' });
    const [form, setForm] = useState({ specialization_name: '', category_id: '' });
    const [editId, setEditId] = useState(null);
    const [showForm, setShowForm] = useState(false);
    const [filterCategory, setFilterCategory] = useState('');

    const loadItems = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiClient.get('/custom-programs/specializations', {
                params: { category_id: filterCategory || undefined }
            });
            setItems(res.data?.data || []);
        } catch (e) {
            showError('Failed to load specializations');
        } finally {
            setLoading(false);
        }
    }, [filterCategory, showError]);

    const loadCategories = useCallback(async () => {
        try {
            const res = await apiClient.get('/custom-programs/categories');
            setCategories(res.data?.data || []);
        } catch (e) { }
    }, []);

    useEffect(() => { loadItems(); }, [loadItems]);
    useEffect(() => { loadCategories(); }, [loadCategories]);

    const handleSave = async () => {
        if (!form.specialization_name?.trim() || !form.category_id) {
            return showError('Specialization name and Category are required');
        }
        setSaving(true);
        try {
            if (editId) {
                await apiClient.put(`/custom-programs/specializations/${editId}`, form);
                success('Specialization updated');
            } else {
                await apiClient.post('/custom-programs/specializations', form);
                success('Specialization created');
            }
            setForm({ specialization_name: '', category_id: '' });
            setEditId(null);
            setShowForm(false);
            loadItems();
        } catch (e) {
            showError(e.response?.data?.message || 'Failed to save specialization');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        setSaving(true);
        try {
            await apiClient.delete(`/custom-programs/specializations/${deleteDialog.id}`);
            success('Specialization deleted');
            setDeleteDialog({ open: false, id: null, name: '' });
            loadItems();
        } catch (e) {
            showError('Failed to delete specialization');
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
                    { label: 'Manage Specializations' },
                ]}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Course Specializations</h1>
                    <p className="text-sm text-gray-500 mt-1">Manage course-specific specializations linked to categories.</p>
                </div>
                <div className="flex gap-3">
                    <select
                        className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                        value={filterCategory}
                        onChange={e => setFilterCategory(e.target.value)}
                    >
                        <option value="">All Categories</option>
                        {categories.map(c => <option key={c._id} value={c._id}>{c.category_name}</option>)}
                    </select>
                    <button
                        onClick={() => { if (showForm) setShowForm(false); else setShowForm(true); }}
                        className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 transition-colors shadow-sm"
                    >
                        {showForm ? <X size={18} /> : <Plus size={18} />}
                        {showForm ? 'Cancel' : 'Add Specialization'}
                    </button>
                </div>
            </div>

            {showForm && (
                <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-6">
                    <div className="flex items-center gap-2 pb-4 border-b border-gray-100">
                        <Tag className="text-blue-600" size={20} />
                        <h2 className="text-lg font-bold text-gray-800">{editId ? 'Edit Specialization' : 'New Course Specialization'}</h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div>
                            <label className="text-xs font-bold text-gray-700 mb-1.5 block uppercase tracking-wider">Parent Category *</label>
                            <select
                                className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                                value={form.category_id}
                                onChange={e => setForm(f => ({ ...f, category_id: e.target.value }))}
                            >
                                <option value="">Select a Category</option>
                                {categories.map(c => <option key={c._id} value={c._id}>{c.category_name}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="text-xs font-bold text-gray-700 mb-1.5 block uppercase tracking-wider">Specialization Name *</label>
                            <input
                                className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                                value={form.specialization_name}
                                onChange={e => setForm(f => ({ ...f, specialization_name: e.target.value }))}
                                placeholder="e.g. Computer Science, Finance, Mechanical"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                        <button
                            onClick={() => { setEditId(null); setForm({ specialization_name: '', category_id: '' }); setShowForm(false); }}
                            className="px-6 py-2.5 border border-gray-300 text-gray-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-colors"
                        >
                            Discard
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={saving}
                            className="flex items-center gap-2 px-8 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 disabled:opacity-60 transition-all"
                        >
                            {saving ? <RefreshCw size={18} className="animate-spin" /> : <Check size={18} />}
                            {saving ? 'Saving...' : (editId ? 'Update' : 'Create')}
                        </button>
                    </div>
                </div>
            )}

            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-3">
                        <RefreshCw size={32} className="animate-spin text-blue-500" />
                        <p className="text-sm font-medium text-gray-500">Loading specializations...</p>
                    </div>
                ) : items.length === 0 ? (
                    <div className="py-20 text-center text-gray-400">
                        <div className="bg-gray-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Tag size={32} className="text-gray-300" />
                        </div>
                        <p>No specializations found. Click "Add Specialization" to start.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50/50 border-b border-gray-100 text-gray-600">
                                <tr>
                                    <th className="px-6 py-4 text-left font-bold uppercase tracking-wider text-[11px]">Specialization Name</th>
                                    <th className="px-6 py-4 text-left font-bold uppercase tracking-wider text-[11px]">Category</th>
                                    <th className="px-6 py-4 text-center font-bold uppercase tracking-wider text-[11px]">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {items.map(s => (
                                    <tr key={s._id} className="hover:bg-blue-50/30 transition-colors group">
                                        <td className="px-6 py-4">
                                            <div className="font-bold text-gray-900">{s.specialization_name}</div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-2 font-medium text-gray-600">
                                                {s.category_id?.category_name || <span className="text-red-400 italic">No Category</span>}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex justify-center gap-3">
                                                <button
                                                    onClick={() => {
                                                        setForm({
                                                            specialization_name: s.specialization_name,
                                                            category_id: s.category_id?._id || ''
                                                        });
                                                        setEditId(s._id);
                                                        setShowForm(true);
                                                    }}
                                                    className="p-2 text-blue-600 hover:bg-blue-100 rounded-xl transition-colors"
                                                >
                                                    <Pencil size={16} />
                                                </button>
                                                <button
                                                    onClick={() => setDeleteDialog({ open: true, id: s._id, name: s.specialization_name })}
                                                    className="p-2 text-red-600 hover:bg-red-100 rounded-xl transition-colors"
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
                            Delete Specialization?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-sm text-gray-500 text-center mt-2 px-4 leading-relaxed">
                            Are you sure you want to delete <span className="font-bold text-gray-800">{deleteDialog.name}</span>?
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
                            {saving ? <RefreshCw size={16} className="animate-spin" /> : 'Delete'}
                        </button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default CustomSpecializations;
