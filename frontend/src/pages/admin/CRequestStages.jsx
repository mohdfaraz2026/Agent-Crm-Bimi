import React, { useState, useEffect } from "react";
import PageHeader from "../../components/layout/PageHeader";
import { useToast } from "../../components/ui/toast";
import { crequestService } from "../../services/crequestService";
import {
  FiPlus, FiTrash2, FiEdit2, FiCheck, FiX, FiLayers, FiRefreshCw
} from "react-icons/fi";

const PRESET_COLORS = [
  "#6366f1", "#8b5cf6", "#ec4899", "#ef4444", "#f59e0b",
  "#10b981", "#14b8a6", "#3b82f6", "#64748b", "#1e293b"
];

const CRequestStages = () => {
  const toast = useToast();
  const [stages, setStages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editId, setEditId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ label: "", color: "#6366f1", description: "", isTerminal: false });
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({});

  const fetchStages = async () => {
    setLoading(true);
    try {
      const res = await crequestService.getAllStages();
      if (res.success) setStages(res.data || []);
    } catch {
      toast.error("Failed to load stages.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchStages(); }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.label.trim()) return toast.error("Label is required.");
    setSaving(true);
    try {
      const res = await crequestService.createStage(form);
      if (res.success) {
        toast.success("Stage created successfully!");
        setStages(prev => [...prev, res.data]);
        setForm({ label: "", color: "#6366f1", description: "", isTerminal: false });
        setShowForm(false);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to create stage.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (stage) => {
    setEditId(stage._id);
    setEditForm({
      label: stage.label,
      color: stage.color,
      description: stage.description || "",
      isTerminal: stage.isTerminal,
      isActive: stage.isActive
    });
  };

  const handleSaveEdit = async (id) => {
    setSaving(true);
    try {
      const res = await crequestService.updateStage(id, editForm);
      if (res.success) {
        toast.success("Stage updated.");
        setStages(prev => prev.map(s => s._id === id ? res.data : s));
        setEditId(null);
      }
    } catch {
      toast.error("Failed to update stage.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this stage?")) return;
    try {
      await crequestService.deleteStage(id);
      setStages(prev => prev.filter(s => s._id !== id));
      toast.success("Stage deleted.");
    } catch {
      toast.error("Failed to delete stage.");
    }
  };

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
      <PageHeader
        title="Request Stages"
        subtitle="Define dynamic stages used by counsellors to manage agent request progress"
        breadcrumbs={[
          { label: "Dashboard", link: "/dashboard" },
          { label: "C Requests", link: "/c-requests" },
          { label: "Manage Stages" }
        ]}
      />

      <div className="max-w-3xl mx-auto mt-6">
        {/* Top bar */}
        <div className="flex items-center justify-between mb-5">
          <button
            onClick={fetchStages}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-500 text-sm font-semibold hover:bg-slate-50 transition-all shadow-sm disabled:opacity-40"
          >
            <FiRefreshCw size={13} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
          <button
            onClick={() => setShowForm(p => !p)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-bold shadow-sm transition-all"
          >
            <FiPlus size={15} />
            New Stage
          </button>
        </div>

        {/* ── Create Form ── */}
        {showForm && (
          <form
            onSubmit={handleCreate}
            className="bg-white border-2 border-indigo-200 rounded-2xl p-6 mb-6 space-y-5 shadow-sm"
          >
            <h3 className="text-sm font-black text-slate-700">Create New Stage</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Label */}
              <div>
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5 block">
                  Label *
                </label>
                <input
                  type="text"
                  value={form.label}
                  onChange={e => setForm(p => ({ ...p, label: e.target.value }))}
                  placeholder="e.g. Under Review"
                  maxLength={80}
                  required
                  className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-300"
                />
              </div>

              {/* Color */}
              <div>
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5 block">
                  Badge Color
                </label>
                <div className="flex gap-2 flex-wrap items-center">
                  {PRESET_COLORS.map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setForm(p => ({ ...p, color: c }))}
                      className={`w-7 h-7 rounded-full transition-all hover:scale-110 ${form.color === c ? "ring-2 ring-offset-2 ring-slate-500 scale-110" : ""}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5 block">
                Description <span className="font-medium normal-case text-slate-400">(optional)</span>
              </label>
              <input
                type="text"
                value={form.description}
                onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                placeholder="Short description of what this stage means"
                maxLength={200}
                className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-300"
              />
            </div>

            {/* Terminal toggle */}
            <label className="flex items-start gap-3 cursor-pointer select-none group">
              <input
                type="checkbox"
                checked={form.isTerminal}
                onChange={e => setForm(p => ({ ...p, isTerminal: e.target.checked }))}
                className="mt-0.5 w-4 h-4 accent-indigo-600 rounded"
              />
              <div>
                <span className="text-sm font-bold text-slate-700">Terminal stage</span>
                <p className="text-xs text-slate-400 font-medium mt-0.5">
                  Marks the request as closed. Once set to this stage, no further replies can be added.
                </p>
              </div>
            </label>

            {/* Live Preview */}
            <div className="flex items-center gap-2 bg-slate-50 rounded-xl px-4 py-3 border border-slate-200">
              <span className="text-xs text-slate-400 font-medium">Live preview:</span>
              <span
                className="px-3 py-1 rounded-full text-xs font-bold text-white shadow-sm"
                style={{ backgroundColor: form.color }}
              >
                {form.label || "Stage Label"}
              </span>
              {form.isTerminal && (
                <span className="px-2 py-0.5 bg-red-50 text-red-500 text-[10px] font-black rounded-full border border-red-100">
                  Terminal
                </span>
              )}
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold hover:bg-slate-50 transition-all"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-60 transition-all"
              >
                {saving ? "Creating..." : "Create Stage"}
              </button>
            </div>
          </form>
        )}

        {/* ── Stages List ── */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-20 bg-white rounded-2xl animate-pulse border border-slate-200" />
            ))}
          </div>
        ) : stages.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
            <div className="h-16 w-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <FiLayers size={26} className="text-slate-400" />
            </div>
            <h3 className="text-lg font-black text-slate-700 mb-1">No stages yet</h3>
            <p className="text-sm text-slate-400 font-medium max-w-xs mx-auto">
              Create stages to let counsellors track and update the status of agent requests.
            </p>
            <button
              onClick={() => setShowForm(true)}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-bold hover:bg-indigo-700 transition-all"
            >
              <FiPlus size={14} />
              Create First Stage
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {stages.map((stage) => (
              <div
                key={stage._id}
                className={`bg-white border rounded-2xl px-5 py-4 flex items-center gap-4 transition-all shadow-sm ${stage.isActive ? "border-slate-200" : "border-slate-100 opacity-60"}`}
              >
                {editId === stage._id ? (
                  /* ── Edit Mode ── */
                  <div className="flex-1 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={editForm.label}
                        onChange={e => setEditForm(p => ({ ...p, label: e.target.value }))}
                        className="border border-indigo-300 rounded-xl px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-200"
                        placeholder="Stage label"
                      />
                      <div className="flex gap-1.5 flex-wrap items-center">
                        {PRESET_COLORS.map(c => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setEditForm(p => ({ ...p, color: c }))}
                            className={`w-6 h-6 rounded-full transition-all hover:scale-110 ${editForm.color === c ? "ring-2 ring-offset-1 ring-slate-400 scale-110" : ""}`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editForm.isTerminal}
                        onChange={e => setEditForm(p => ({ ...p, isTerminal: e.target.checked }))}
                        className="accent-indigo-600 w-4 h-4"
                      />
                      <span className="text-xs font-semibold text-slate-600">Terminal stage (closes request)</span>
                    </label>
                  </div>
                ) : (
                  /* ── View Mode ── */
                  <div className="flex-1 flex items-center gap-3">
                    <span className="w-3 h-3 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: stage.color }} />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-black text-slate-800">{stage.label}</span>
                        {stage.isTerminal && (
                          <span className="px-2 py-0.5 bg-red-50 text-red-500 text-[9px] font-black rounded-full uppercase tracking-widest border border-red-100">
                            Terminal
                          </span>
                        )}
                        {!stage.isActive && (
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-400 text-[9px] font-black rounded-full uppercase">
                            Inactive
                          </span>
                        )}
                        <span
                          className="px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white shrink-0"
                          style={{ backgroundColor: stage.color }}
                        >
                          {stage.label}
                        </span>
                      </div>
                      {stage.description && (
                        <p className="text-xs text-slate-400 font-medium mt-0.5">{stage.description}</p>
                      )}
                      <p className="text-[10px] text-slate-300 font-mono mt-0.5">key: {stage.value}</p>
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {editId === stage._id ? (
                    <>
                      <button
                        onClick={() => handleSaveEdit(stage._id)}
                        disabled={saving}
                        className="p-2 rounded-xl bg-green-100 text-green-600 hover:bg-green-200 transition-all disabled:opacity-60"
                        title="Save"
                      >
                        <FiCheck size={14} />
                      </button>
                      <button
                        onClick={() => setEditId(null)}
                        className="p-2 rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 transition-all"
                        title="Cancel"
                      >
                        <FiX size={14} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => handleEdit(stage)}
                        className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-indigo-600 transition-all"
                        title="Edit"
                      >
                        <FiEdit2 size={14} />
                      </button>
                      <button
                        onClick={() => handleDelete(stage._id)}
                        className="p-2 rounded-xl hover:bg-red-50 text-slate-300 hover:text-red-500 transition-all"
                        title="Delete"
                      >
                        <FiTrash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Info note */}
        {stages.length > 0 && (
          <div className="mt-6 bg-white border border-slate-200 rounded-2xl p-4 flex gap-3 items-start shadow-sm">
            <FiLayers size={18} className="text-indigo-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-black text-slate-700 mb-0.5">How stages work</p>
              <p className="text-xs text-slate-400 font-medium leading-relaxed">
                Counsellors can select a stage when replying to an agent's request, or update it independently.
                Terminal stages mark the conversation as closed and prevent further replies.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CRequestStages;
