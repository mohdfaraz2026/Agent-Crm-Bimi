import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Pencil, Trash2, X, Check, Layers, RefreshCw } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import apiClient from '../../services/apiClient';
import { useToast } from '../../components/ui/toast';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../../components/ui/alert-dialog";

const CustomCategories = () => {
    const { success, error: showError } = useToast();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [deleteDialog, setDeleteDialog] = useState({ open: false, id: null, name: '' });
    const [form, setForm] = useState({ category_name: '' });
    const [editId, setEditId] = useState(null);
    const [showForm, setShowForm] = useState(false);

    const loadItems = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiClient.get('/custom-programs/categories');
            setItems(res.data?.data || []);
        } catch (e) {
            showError('Failed to load categories');
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => { loadItems(); }, [loadItems]);

    const handleSave = async () => {
        if (!form.category_name?.trim()) return showError('Category name is required');
        setSaving(true);
        try {
            if (editId) {
                await apiClient.put(`/custom-programs/categories/${editId}`, form);
                success('Category updated');
            } else {
                await apiClient.post('/custom-programs/categories', form);
                success('Category created');
            }
            setForm({ category_name: '' });
            setEditId(null);
            setShowForm(false);
            loadItems();
        } catch (e) {
            showError(e.response?.data?.message || 'Failed to save category');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        setSaving(true);
        try {
            await apiClient.delete(`/custom-programs/categories/${deleteDialog.id}`);
            success('Category deleted');
            setDeleteDialog({ open: false, id: null, name: '' });
            loadItems();
        } catch (e) {
            showError('Failed to delete category');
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
                    { label: 'Manage Categories' },
                ]}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Course Categories</h1>
                    <p className="text-sm text-gray-500 mt-1">Define global course categories for your custom programs.</p>
                </div>
                <button
                    onClick={() => { if (showForm) setShowForm(false); else setShowForm(true); }}
                    className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 transition-colors shadow-sm"
                >
                    {showForm ? <X size={18} /> : <Plus size={18} />}
                    {showForm ? 'Cancel' : 'Add Category'}
                </button>
            </div>

            {showForm && (
                <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-6">
                    <div className="flex items-center gap-2 pb-4 border-b border-gray-100">
                        <Layers className="text-blue-600" size={20} />
                        <h2 className="text-lg font-bold text-gray-800">{editId ? 'Edit Category' : 'New Course Category'}</h2>
                    </div>

                    <div>
                        <label className="text-xs font-bold text-gray-700 mb-1.5 block uppercase tracking-wider">Category Name *</label>
                        <input
                            className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                            value={form.category_name}
                            onChange={e => setForm({ category_name: e.target.value })}
                            placeholder="e.g. Engineering, Business, Arts"
                        />
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                        <button
                            onClick={() => { setEditId(null); setForm({ category_name: '' }); setShowForm(false); }}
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
                        <p className="text-sm font-medium text-gray-500">Loading categories...</p>
                    </div>
                ) : items.length === 0 ? (
                    <div className="py-20 text-center text-gray-400">
                        <div className="bg-gray-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Layers size={32} className="text-gray-300" />
                        </div>
                        <p>No categories found. Click "Add Category" to start.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50/50 border-b border-gray-100 text-gray-600">
                                <tr>
                                    <th className="px-6 py-4 text-left font-bold uppercase tracking-wider text-[11px]">Category Name</th>
                                    <th className="px-6 py-4 text-center font-bold uppercase tracking-wider text-[11px]">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {items.map(c => (
                                    <tr key={c._id} className="hover:bg-blue-50/30 transition-colors group">
                                        <td className="px-6 py-4">
                                            <div className="font-bold text-gray-900">{c.category_name}</div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex justify-center gap-3">
                                                <button
                                                    onClick={() => { setForm({ category_name: c.category_name }); setEditId(c._id); setShowForm(true); }}
                                                    className="p-2 text-blue-600 hover:bg-blue-100 rounded-xl transition-colors"
                                                >
                                                    <Pencil size={16} />
                                                </button>
                                                <button
                                                    onClick={() => setDeleteDialog({ open: true, id: c._id, name: c.category_name })}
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
                            Delete Category?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-sm text-gray-500 text-center mt-2 px-4 leading-relaxed">
                            Are you sure you want to delete <span className="font-bold text-gray-800">{deleteDialog.name}</span>?
                            <br /><span className="mt-2 block text-red-500 font-medium">This will also affect all sub-items and programs linked to this category.</span>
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

export default CustomCategories;
