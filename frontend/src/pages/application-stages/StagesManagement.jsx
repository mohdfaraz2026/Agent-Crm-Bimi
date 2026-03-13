import React, { useState, useEffect } from "react";
import { FiGrid, FiPlus, FiEdit, FiTrash2, FiLayers, FiCheckCircle, FiMenu, FiChevronDown, FiChevronRight } from "react-icons/fi";
import { Reorder, motion, AnimatePresence } from "framer-motion";
import PageHeader from "../../components/layout/PageHeader";
import { stageService } from "../../services/stageService";
import { departmentService } from "../../services/departmentService";
import { useToast } from "../../components/ui/toast";
import { useSelector } from "react-redux";
import { ROLES } from "../../utils/constants";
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

const StagesManagement = () => {
    const toast = useToast();
    const { user } = useSelector((state) => state.auth);
    const [stages, setStages] = useState([]);
    const [departments, setDepartments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [expandedStageId, setExpandedStageId] = useState(null);
    const [stageForm, setStageForm] = useState({ name: "" });
    const [subStageForm, setSubStageForm] = useState({ name: "", stageId: "", departmentId: "" });
    const [activeForm, setActiveForm] = useState('stage');
    const [editing, setEditing] = useState(null);
    const [deleteConfirm, setDeleteConfirm] = useState(null);

    const fetchData = async () => {
        setLoading(true);
        try {
            if (user?.role === ROLES.AGENT) {
                const stagesRes = await stageService.getStagesWithSubStages();
                setStages(stagesRes.data || []);
            } else {
                const [stagesRes, deptsRes] = await Promise.all([
                    stageService.getStagesWithSubStages(),
                    departmentService.getAllDepartments()
                ]);
                setStages(stagesRes.data || []);
                setDepartments(deptsRes.data || []);
            }
        } catch (error) {
            toast.error("Failed to load management data");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchData(); }, []);

    const toggleExpand = (id) => {
        setExpandedStageId(prev => prev === id ? null : id);
    };

    const handleStageSubmit = async (e) => {
        e.preventDefault();
        try {
            if (editing && editing.type === 'stage') {
                await stageService.updateStage(editing.id, stageForm);
                toast.success("Stage updated successfully");
            } else {
                await stageService.createStage(stageForm);
                toast.success("Stage created successfully");
            }
            setStageForm({ name: "" });
            setEditing(null);
            fetchData();
        } catch (error) {
            toast.error(error.response?.data?.message || "Operation failed");
        }
    };

    const handleSubStageSubmit = async (e) => {
        e.preventDefault();
        try {
            if (editing && editing.type === 'substage') {
                await stageService.updateSubStage(editing.id, subStageForm);
                toast.success("Sub-stage updated");
            } else {
                await stageService.createSubStage(subStageForm);
                toast.success("Sub-stage created");
            }
            setSubStageForm({ name: "", stageId: "", departmentId: "" });
            setEditing(null);
            fetchData();
        } catch (error) {
            toast.error(error.response?.data?.message || "Operation failed");
        }
    };

    const handleDelete = async () => {
        if (!deleteConfirm) return;
        const { type, id } = deleteConfirm;
        try {
            if (type === 'stage') await stageService.deleteStage(id);
            else await stageService.deleteSubStage(id);
            toast.success(`Deleted successfully`);
            setDeleteConfirm(null);
            fetchData();
        } catch (error) {
            toast.error(error.response?.data?.message || "Delete failed");
        }
    };

    const startEdit = (type, item) => {
        setEditing({ type, id: item._id });
        if (type === 'stage') {
            setStageForm({ name: item.name });
            setActiveForm('stage');
        } else {
            setSubStageForm({ name: item.name, stageId: item.stageId?._id || item.stageId, departmentId: item.departmentId?._id || "" });
            setActiveForm('substage');
            setExpandedStageId(item.stageId?._id || item.stageId);
        }
    };

    const cancelEdit = () => {
        setEditing(null);
        setStageForm({ name: "" });
        setSubStageForm({ name: "", stageId: "", departmentId: "" });
    };

    const handleSubStageDirect = (stageId) => {
        setEditing(null);
        setSubStageForm({ name: "", stageId, departmentId: "" });
        setActiveForm('substage');
        setExpandedStageId(stageId);
    };

    const handleSubStageFormChange = (newForm) => {
        setSubStageForm(newForm);
        if (newForm.stageId) setExpandedStageId(newForm.stageId);
    };

    const handleReorderStages = async (newOrder) => {
        setStages(newOrder);
        try {
            const reorderedData = newOrder.map((s, i) => ({ id: s._id, order: i }));
            await stageService.reorderStages(reorderedData);
        } catch {
            toast.error("Failed to save order");
            fetchData();
        }
    };

    const handleReorderSubStages = async (stageId, newSubOrder) => {
        // Update local state first for smooth UI
        const updatedStages = stages.map(s => {
            if (s._id === stageId) {
                return { ...s, subStages: newSubOrder };
            }
            return s;
        });
        setStages(updatedStages);

        try {
            const reorderedData = newSubOrder.map((ss, i) => ({ id: ss._id, order: i }));
            await stageService.reorderSubStages(reorderedData);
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
                    { label: 'Application Stages' },
                ]}
            />

            <div className="mb-6 px-1">
                <h1 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                    <FiLayers className="text-indigo-600" size={22} />
                    Application Stages
                </h1>
                <p className="text-gray-500 mt-0.5 text-sm">Manage application categories and sub-stages</p>
            </div>

            <div className="grid lg:grid-cols-12 gap-6">
                {/* ── Form Panel ── */}
                {user?.role !== ROLES.AGENT && (
                    <div className="lg:col-span-4 space-y-4">
                        <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
                            {/* Tabs */}
                            <div className="flex border-b border-gray-200">
                                <button
                                    onClick={() => setActiveForm('stage')}
                                    className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-semibold transition-colors ${activeForm === 'stage' ? 'text-indigo-600 border-b-2 border-indigo-600 bg-indigo-50/40' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'}`}
                                >
                                    <FiLayers size={15} /> Stage
                                </button>
                                <button
                                    onClick={() => setActiveForm('substage')}
                                    className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-semibold transition-colors ${activeForm === 'substage' ? 'text-indigo-600 border-b-2 border-indigo-600 bg-indigo-50/40' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'}`}
                                >
                                    <FiGrid size={15} /> Sub-Stage
                                </button>
                            </div>

                            <div className="p-5">
                                {activeForm === 'stage' ? (
                                    <form onSubmit={handleStageSubmit} className="space-y-4">
                                        <div>
                                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5 block">Stage Name</label>
                                            <input
                                                type="text"
                                                value={stageForm.name}
                                                onChange={(e) => setStageForm({ name: e.target.value })}
                                                className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm transition-all"
                                                placeholder="e.g. Documentation"
                                                required
                                            />
                                        </div>
                                        <div className="flex gap-2">
                                            <button type="submit" className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 rounded-md text-sm transition-all flex items-center justify-center gap-2">
                                                {editing ? <FiCheckCircle size={16} /> : <FiPlus size={16} />}
                                                {editing ? "Update Stage" : "Add Stage"}
                                            </button>
                                            {editing && (
                                                <button type="button" onClick={cancelEdit} className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-600 font-semibold rounded-md text-sm transition-all">
                                                    Cancel
                                                </button>
                                            )}
                                        </div>
                                    </form>
                                ) : (
                                    <form onSubmit={handleSubStageSubmit} className="space-y-4">
                                        <div>
                                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5 block">Parent Stage</label>
                                            <select
                                                value={subStageForm.stageId}
                                                onChange={(e) => handleSubStageFormChange({ ...subStageForm, stageId: e.target.value })}
                                                className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm transition-all"
                                                required
                                            >
                                                <option value="">Select Stage</option>
                                                {stages.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5 block">Department (Optional)</label>
                                            <select
                                                value={subStageForm.departmentId}
                                                onChange={(e) => handleSubStageFormChange({ ...subStageForm, departmentId: e.target.value })}
                                                className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm transition-all"
                                            >
                                                <option value="">None</option>
                                                {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5 block">Sub-Stage Name</label>
                                            <input
                                                type="text"
                                                value={subStageForm.name}
                                                onChange={(e) => setSubStageForm({ ...subStageForm, name: e.target.value })}
                                                className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm transition-all"
                                                placeholder="e.g. Document Upload"
                                                required
                                            />
                                        </div>
                                        <div className="flex gap-2">
                                            <button type="submit" className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 rounded-md text-sm transition-all flex items-center justify-center gap-2">
                                                {editing ? <FiCheckCircle size={16} /> : <FiPlus size={16} />}
                                                {editing ? "Update" : "Add Sub-Stage"}
                                            </button>
                                            {editing && (
                                                <button type="button" onClick={cancelEdit} className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-600 font-semibold rounded-md text-sm transition-all">
                                                    Cancel
                                                </button>
                                            )}
                                        </div>
                                    </form>
                                )}
                            </div>
                        </div>

                        <div className="bg-indigo-50 border border-indigo-200 p-4 rounded-lg text-sm text-indigo-800">
                            <p className="font-semibold mb-1 flex items-center gap-1.5"><FiGrid size={14} className="text-indigo-600" /> Tip</p>
                            <p className="text-indigo-700 text-xs leading-relaxed">Stages are main workflow steps. Sub-stages break them into smaller actionable items.</p>
                        </div>
                    </div>
                )}

                {/* ── Stages List ── */}
                <div className={user?.role === ROLES.AGENT ? "lg:col-span-12" : "lg:col-span-8"}>
                    <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
                        {/* Header */}
                        <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
                            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Application Stages ({stages.length})</span>
                            {user?.role !== ROLES.AGENT && <span className="text-xs text-gray-400">Drag to reorder</span>}
                        </div>

                        {loading ? (
                            <div className="p-10 text-center text-gray-400 text-sm">Loading...</div>
                        ) : stages.length === 0 ? (
                            <div className="p-16 text-center">
                                <FiLayers size={36} className="text-gray-300 mx-auto mb-3" />
                                <p className="text-gray-500 font-medium">No stages yet</p>
                                <p className="text-gray-400 text-sm mt-1">Add a stage using the form on the left.</p>
                            </div>
                        ) : (
                            <Reorder.Group axis="y" values={stages} onReorder={handleReorderStages}>
                                {stages.map((stage, index) => {
                                    // Assuming stage.subStages is now populated directly from getStagesWithSubStages
                                    const relatedSubStages = (stage.subStages || [])
                                        .sort((a, b) => (a.order || 0) - (b.order || 0));
                                    const isExpanded = expandedStageId === stage._id;

                                    return (
                                        <Reorder.Item key={stage._id} value={stage} className="border-b border-gray-100 last:border-b-0">
                                            {/* Stage Row */}
                                            <div
                                                className={`flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors cursor-pointer ${isExpanded ? 'bg-indigo-50/40' : ''}`}
                                                onClick={() => toggleExpand(stage._id)}
                                            >
                                                {/* Drag handle */}
                                                {user?.role !== ROLES.AGENT && (
                                                    <div
                                                        className="cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-400 shrink-0"
                                                        onClick={e => e.stopPropagation()}
                                                    >
                                                        <FiMenu size={16} />
                                                    </div>
                                                )}

                                                {/* Number badge */}
                                                <div className="w-7 h-7 rounded-md bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-bold shrink-0">
                                                    {index + 1}
                                                </div>

                                                {/* Name + count */}
                                                <div className="flex-1 min-w-0">
                                                    <span className="font-semibold text-gray-800 text-sm">{stage.name}</span>
                                                    {relatedSubStages.length > 0 && (
                                                        <span className="ml-2 text-xs text-gray-400 font-medium">{relatedSubStages.length} sub-stage{relatedSubStages.length > 1 ? 's' : ''}</span>
                                                    )}
                                                </div>

                                                {/* Actions */}
                                                {user?.role !== ROLES.AGENT && (
                                                    <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                                                        <button
                                                            onClick={() => handleSubStageDirect(stage._id)}
                                                            className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors"
                                                            title="Add Sub-stage"
                                                        >
                                                            <FiPlus size={15} />
                                                        </button>
                                                        <button
                                                            onClick={() => startEdit('stage', stage)}
                                                            className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors"
                                                        >
                                                            <FiEdit size={14} />
                                                        </button>
                                                        <button
                                                            onClick={() => setDeleteConfirm({ type: 'stage', id: stage._id, name: stage.name })}
                                                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                                                        >
                                                            <FiTrash2 size={14} />
                                                        </button>
                                                    </div>
                                                )}

                                                {/* Expand chevron */}
                                                <div className="text-gray-400 shrink-0">
                                                    {isExpanded ? <FiChevronDown size={16} /> : <FiChevronRight size={16} />}
                                                </div>
                                            </div>

                                            {/* Sub-stages */}
                                            <AnimatePresence initial={false}>
                                                {isExpanded && (
                                                    <motion.div
                                                        initial={{ height: 0, opacity: 0 }}
                                                        animate={{ height: "auto", opacity: 1 }}
                                                        exit={{ height: 0, opacity: 0 }}
                                                        transition={{ duration: 0.25, ease: "easeInOut" }}
                                                        className="overflow-hidden"
                                                    >
                                                        <div className="bg-gray-50 border-t border-gray-100">
                                                            {relatedSubStages.length === 0 ? (
                                                                <p className="px-12 py-3 text-xs text-gray-400 italic">No sub-stages. Click + to add one.</p>
                                                            ) : (
                                                                <Reorder.Group
                                                                    axis="y"
                                                                    values={relatedSubStages}
                                                                    onReorder={(newOrder) => handleReorderSubStages(stage._id, newOrder)}
                                                                >
                                                                    {relatedSubStages.map((sub) => (
                                                                        <Reorder.Item
                                                                            key={sub._id}
                                                                            value={sub}
                                                                            className="flex items-center gap-3 px-4 py-2.5 pl-12 border-b border-gray-100 last:border-b-0 hover:bg-gray-100/60 transition-colors"
                                                                        >
                                                                            {user?.role !== ROLES.AGENT && (
                                                                                <div className="cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-400 shrink-0">
                                                                                    <FiMenu size={14} />
                                                                                </div>
                                                                            )}
                                                                            <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                                                                            <div className="flex-1 min-w-0">
                                                                                <span className="text-sm text-gray-700 font-medium">{sub.name}</span>
                                                                                {sub.departmentId && (
                                                                                    <span className="ml-2 text-[10px] text-white bg-indigo-500 px-1.5 py-0.5 rounded uppercase font-bold tracking-wider">
                                                                                        {sub.departmentId.name}
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            {user?.role !== ROLES.AGENT && (
                                                                                <div className="flex items-center gap-1 shrink-0">
                                                                                    <button
                                                                                        onClick={() => startEdit('substage', sub)}
                                                                                        className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors"
                                                                                    >
                                                                                        <FiEdit size={13} />
                                                                                    </button>
                                                                                    <button
                                                                                        onClick={() => setDeleteConfirm({ type: 'sub-stage', id: sub._id, name: sub.name })}
                                                                                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                                                                                    >
                                                                                        <FiTrash2 size={13} />
                                                                                    </button>
                                                                                </div>
                                                                            )}
                                                                        </Reorder.Item>
                                                                    ))}
                                                                </Reorder.Group>
                                                            )}
                                                        </div>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </Reorder.Item>
                                    );
                                })}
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
                            Delete {deleteConfirm?.type === 'stage' ? 'Stage' : 'Sub-Stage'}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete <strong>{deleteConfirm?.name}</strong>?
                            {deleteConfirm?.type === 'stage' && " Delete all linked sub-stages first."}
                            {" "}This action cannot be undone.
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

export default StagesManagement;
