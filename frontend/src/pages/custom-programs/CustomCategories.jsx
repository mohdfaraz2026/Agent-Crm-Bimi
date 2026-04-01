import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Pencil, Trash2, X, Check, Layers, RefreshCw, RotateCcw, Search } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import apiClient from '../../services/apiClient';
import { useToast } from '../../components/ui/toast';
import { useLocation } from 'react-router-dom';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../../components/ui/alert-dialog";

const CustomCategories = () => {
    const location = useLocation();
    const isTrashView = location.pathname.includes('/custom-programs/categories/trash');
    const { success, error: showError } = useToast();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [deleteDialog, setDeleteDialog] = useState({ open: false, id: null, name: '' });
    const [form, setForm] = useState({ category_name: '' });
    const [editId, setEditId] = useState(null);
    const [showForm, setShowForm] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [restoreDialog, setRestoreDialog] = useState({ open: false, id: null, name: '' });
    const [permanentDeleteDialog, setPermanentDeleteDialog] = useState({ open: false, id: null, name: '' });

    const loadItems = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiClient.get(isTrashView ? '/custom-programs/categories/trash' : '/custom-programs/categories');
            setItems(res.data?.data || []);
        } catch {
            showError('Failed to load categories');
        } finally {
            setLoading(false);
        }
    }, [showError, isTrashView]);

    useEffect(() => { loadItems(); }, [loadItems]);

    const filteredItems = items.filter(c => 
        c.category_name?.toLowerCase().includes(searchQuery.toLowerCase())
    );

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
        } catch {
            showError('Failed to delete category');
        } finally {
            setSaving(false);
        }
    };

    const handleRestore = async () => {
        setSaving(true);
        try {
            await apiClient.put(`/custom-programs/categories/${restoreDialog.id}/restore`);
            success('Category restored');
            setRestoreDialog({ open: false, id: null, name: '' });
            loadItems();
        } catch (e) {
            showError(e.response?.data?.message || 'Failed to restore category');
        } finally {
            setSaving(false);
        }
    };

    const handlePermanentDelete = async () => {
        setSaving(true);
        try {
            await apiClient.delete(`/custom-programs/categories/${permanentDeleteDialog.id}/permanent`);
            success('Category permanently deleted');
            setPermanentDeleteDialog({ open: false, id: null, name: '' });
            loadItems();
        } catch (e) {
            showError(e.response?.data?.message || 'Failed to permanently delete category');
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
                    { label: 'Manage Categories', link: '/custom-programs/categories' },
                    ...(isTrashView ? [{ label: 'Trash' }] : []),
                ]}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">{isTrashView ? 'Category Trash' : 'Course Categories'}</h1>
                    <p className="text-sm text-gray-500 mt-1">
                        {isTrashView
                            ? 'Restore or permanently delete removed categories.'
                            : 'Define global course categories for your custom programs.'}
                    </p>
                </div>
                {!isTrashView && (
                    <button
                        onClick={() => { if (showForm) setShowForm(false); else setShowForm(true); }}
                        className="flex w-full sm:w-auto items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 transition-colors shadow-sm"
                    >
                        {showForm ? <X size={18} /> : <Plus size={18} />}
                        {showForm ? 'Cancel' : 'Add Category'}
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
                            placeholder="Search categories..."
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
                            <Layers size={22} strokeWidth={2.5} />
                        </div>
                        <div>
                            <h2 className="text-[17px] font-black text-gray-900 tracking-tight">
                                {editId ? 'Edit Category' : 'Create New Category'}
                            </h2>
                            <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mt-0.5">
                                {editId ? 'Update existing category details' : 'Define a new course classification'}
                            </p>
                        </div>
                    </div>

                    <div>
                        <label className="text-xs font-bold text-gray-700 mb-1.5 block uppercase tracking-wider">Category Name *</label>
                        <input
                            className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all focus:bg-white"
                            value={form.category_name}
                            onChange={e => setForm({ category_name: e.target.value })}
                            placeholder="e.g. Engineering, Business, Arts"
                        />
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-4 border-t border-gray-100">
                        <button
                            onClick={() => { setEditId(null); setForm({ category_name: '' }); setShowForm(false); }}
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
                            {saving ? 'Saving...' : (editId ? 'Update Category' : 'Create Category')}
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
                ) : filteredItems.length === 0 ? (
                    <div className="py-20 text-center px-4">
                        <div className="bg-gray-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Layers size={32} className="text-gray-300" />
                        </div>
                        <h3 className="text-lg font-bold text-gray-800">No Categories Found</h3>
                        <p className="text-sm text-gray-500 mt-1 max-w-xs mx-auto">Try adjusting your filters or search query.</p>
                    </div>
                ) : (
                    <>
                        {/* Mobile view */}
                        <div className="md:hidden grid grid-cols-1 gap-4 p-4 bg-gray-50/30">
                            {filteredItems.map(c => (
                                <div key={c._id} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow relative">
                                    <div className="mb-4">
                                        <div className="text-[10px] font-black uppercase tracking-widest text-blue-400 mb-1">Category Name</div>
                                        <div className="font-bold text-[16px] text-gray-900">{c.category_name}</div>
                                    </div>

                                    <div className="flex gap-2 pt-3 border-t border-gray-100">
                                        <button
                                            onClick={() => {
                                                if (isTrashView) {
                                                    setRestoreDialog({ open: true, id: c._id, name: c.category_name });
                                                    return;
                                                }
                                                setForm({ category_name: c.category_name });
                                                setEditId(c._id);
                                                setShowForm(true);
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
                                                    setPermanentDeleteDialog({ open: true, id: c._id, name: c.category_name });
                                                    return;
                                                }
                                                setDeleteDialog({ open: true, id: c._id, name: c.category_name });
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
                                        <th className="px-6 py-5 text-left font-bold uppercase tracking-wider text-[11px]">Category Name</th>
                                        <th className="px-6 py-5 text-center font-bold uppercase tracking-wider text-[11px]">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {items.map(c => (
                                        <tr key={c._id} className="hover:bg-blue-50/30 transition-colors group">
                                            <td className="px-6 py-5 font-bold text-gray-900 group-hover:text-blue-600 transition-colors">
                                                {c.category_name}
                                            </td>
                                            <td className="px-6 py-5">
                                                <div className="flex justify-center gap-3">
                                                    <button
                                                        onClick={() => {
                                                            if (isTrashView) {
                                                                setRestoreDialog({ open: true, id: c._id, name: c.category_name });
                                                                return;
                                                            }
                                                            setForm({ category_name: c.category_name });
                                                            setEditId(c._id);
                                                            setShowForm(true);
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
                                                                setPermanentDeleteDialog({ open: true, id: c._id, name: c.category_name });
                                                                return;
                                                            }
                                                            setDeleteDialog({ open: true, id: c._id, name: c.category_name });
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
                            Delete Category?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-sm text-gray-500 text-center mt-2 px-4 leading-relaxed">
                            Are you sure you want to delete <span className="font-bold text-gray-800">{deleteDialog.name}</span>?
                            <br /><span className="mt-2 block text-red-500 font-medium">This will permanently remove this category.</span>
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

            <AlertDialog
                open={restoreDialog.open}
                onOpenChange={(open) => !open && setRestoreDialog({ open: false, id: null, name: '' })}
            >
                <AlertDialogContent className="rounded-2xl max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl font-bold text-gray-900 text-center">
                            Restore Category?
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
                            Delete Category Permanently?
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

export default CustomCategories;
