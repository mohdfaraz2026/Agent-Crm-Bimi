import React, { useState, useEffect } from "react";
import { FiGrid, FiPlus, FiEdit, FiTrash2, FiLayers, FiCheckCircle, FiMenu } from "react-icons/fi";
import { Reorder } from "framer-motion";
import PageHeader from "../../components/layout/PageHeader";
import { departmentService } from "../../services/departmentService";
import { useToast } from "../../components/ui/toast";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "../../components/ui/alert-dialog";

const DepartmentManagement = () => {
    const toast = useToast();
    const [departments, setDepartments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [form, setForm] = useState({ name: "" });
    const [editing, setEditing] = useState(null);
    const [deleteConfirm, setDeleteConfirm] = useState(null);

    const fetchData = async () => {
        setLoading(true);
        try {
            const res = await departmentService.getAllDepartments();
            setDepartments(res.data || []);
        } catch (error) {
            toast.error("Failed to load departments");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchData(); }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            if (editing) {
                await departmentService.updateDepartment(editing.id, form);
                toast.success("Department updated successfully");
            } else {
                await departmentService.createDepartment(form);
                toast.success("Department created successfully");
            }
            setForm({ name: "" });
            setEditing(null);
            fetchData();
        } catch (error) {
            toast.error(error.response?.data?.message || "Operation failed");
        }
    };

    const handleDelete = async () => {
        if (!deleteConfirm) return;
        try {
            await departmentService.deleteDepartment(deleteConfirm.id);
            toast.success(`Deleted successfully`);
            setDeleteConfirm(null);
            fetchData();
        } catch (error) {
            toast.error(error.response?.data?.message || "Delete failed");
        }
    };

    const startEdit = (item) => {
        setEditing({ id: item._id });
        setForm({ name: item.name });
    };

    const cancelEdit = () => {
        setEditing(null);
        setForm({ name: "" });
    };

    const handleReorder = async (newOrder) => {
        setDepartments(newOrder);
        try {
            const reorderedData = newOrder.map((d, i) => ({ id: d._id, order: i }));
            await departmentService.reorderDepartments(reorderedData);
        } catch {
            toast.error("Failed to save order");
            fetchData();
        }
    };

    return (
        <div className="p-4 md:p-6 bg-gray-50 min-h-screen">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Application Department' },
                ]}
            />

            <div className="mb-6 px-1">
                <h1 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                    <FiGrid className="text-indigo-600" size={22} />
                    Application Department
                </h1>
                <p className="text-gray-500 mt-0.5 text-sm">Manage names and positions of application departments</p>
            </div>

            <div className="grid lg:grid-cols-12 gap-6">
                {/* ── Form Panel ── */}
                <div className="lg:col-span-4 space-y-4">
                    <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden p-5">
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5 block">Department Name</label>
                                <input
                                    type="text"
                                    value={form.name}
                                    onChange={(e) => setForm({ name: e.target.value })}
                                    className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm transition-all"
                                    placeholder="e.g. Sales"
                                    required
                                />
                            </div>
                            <div className="flex gap-2">
                                <button type="submit" className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 rounded-md text-sm transition-all flex items-center justify-center gap-2">
                                    {editing ? <FiCheckCircle size={16} /> : <FiPlus size={16} />}
                                    {editing ? "Update Dept" : "Add Dept"}
                                </button>
                                {editing && (
                                    <button type="button" onClick={cancelEdit} className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-600 font-semibold rounded-md text-sm transition-all">
                                        Cancel
                                    </button>
                                )}
                            </div>
                        </form>
                    </div>

                    <div className="bg-indigo-50 border border-indigo-200 p-4 rounded-lg text-sm text-indigo-800">
                        <p className="font-semibold mb-1 flex items-center gap-1.5"><FiLayers size={14} className="text-indigo-600" /> Note</p>
                        <p className="text-indigo-700 text-xs leading-relaxed">You can reorder departments by dragging them in the list. This order will be used throughout the application.</p>
                    </div>
                </div>

                {/* ── Departments List ── */}
                <div className="lg:col-span-8">
                    <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
                        {/* Header */}
                        <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
                            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Departments ({departments.length})</span>
                            <span className="text-xs text-gray-400">Drag to reorder</span>
                        </div>

                        {loading ? (
                            <div className="p-10 text-center text-gray-400 text-sm">Loading...</div>
                        ) : departments.length === 0 ? (
                            <div className="p-16 text-center">
                                <FiGrid size={36} className="text-gray-300 mx-auto mb-3" />
                                <p className="text-gray-500 font-medium">No departments yet</p>
                                <p className="text-gray-400 text-sm mt-1">Add a department using the form on the left.</p>
                            </div>
                        ) : (
                            <Reorder.Group axis="y" values={departments} onReorder={handleReorder}>
                                {departments.map((dept, index) => (
                                    <Reorder.Item key={dept._id} value={dept} className="border-b border-gray-100 last:border-b-0">
                                        <div className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors">
                                            {/* Drag handle */}
                                            <div className="cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-400 shrink-0">
                                                <FiMenu size={16} />
                                            </div>

                                            {/* Number badge */}
                                            <div className="w-7 h-7 rounded-md bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-bold shrink-0">
                                                {index + 1}
                                            </div>

                                            {/* Name */}
                                            <div className="flex-1 min-w-0">
                                                <span className="font-semibold text-gray-800 text-sm">{dept.name}</span>
                                            </div>

                                            {/* Actions */}
                                            <div className="flex items-center gap-1 shrink-0">
                                                <button
                                                    onClick={() => startEdit(dept)}
                                                    className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors"
                                                >
                                                    <FiEdit size={14} />
                                                </button>
                                                <button
                                                    onClick={() => setDeleteConfirm({ id: dept._id, name: dept.name })}
                                                    className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                                                >
                                                    <FiTrash2 size={14} />
                                                </button>
                                            </div>
                                        </div>
                                    </Reorder.Item>
                                ))}
                            </Reorder.Group>
                        )}
                    </div>
                </div>
            </div>

            {/* Delete Dialog */}
            <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-red-600 flex items-center gap-2">
                            <FiTrash2 size={18} />
                            Delete Department
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete <strong>{deleteConfirm?.name}</strong>? This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700 text-white">
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default DepartmentManagement;
