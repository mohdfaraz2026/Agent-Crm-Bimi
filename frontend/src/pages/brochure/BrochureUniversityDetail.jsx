import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { brochureService } from "../../services/brochureService";
import {
    FiGlobe, FiLayers, FiFileText, FiFolder, FiChevronLeft, FiCopy, FiInfo, FiExternalLink, FiClock, FiGrid, FiDownload, FiTrash2, FiEdit, FiEye, FiChevronDown, FiPlus, FiFile
} from "react-icons/fi";
import { useToast } from "../../components/ui/toast";
import PageHeader from "../../components/layout/PageHeader";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../../components/ui/alert-dialog";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "../../components/ui/dialog";

const BrochureUniversityDetail = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const toast = useToast();
    const [university, setUniversity] = useState(null);
    const [docs, setDocs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [types, setTypes] = useState([]);

    const { user } = useSelector((s) => s.auth);
    const isAdmin = user?.role === "SUPER_ADMIN" || user?.role === "ADMIN";

    // Edit/Delete States
    const [editItem, setEditItem] = useState(null); // { type, id, data }
    const [editForm, setEditForm] = useState({ title: "", url: "", file: null, name: "", country: "", brochure_type_id: "" });
    const [deleteItem, setDeleteItem] = useState(null); // { type, id, label }
    const [showStrongWarning, setShowStrongWarning] = useState(false);
    const editFileRef = React.useRef(null);

    // Global Filter State
    const [allCountries, setAllCountries] = useState([]);
    const [allUniversityPrograms, setAllUniversityPrograms] = useState([]);
    const [filterCountry, setFilterCountry] = useState("");
    const [filterUni, setFilterUni] = useState("");

    useEffect(() => {
        const fetchData = async () => {
            if (!university) setLoading(true);
            else setRefreshing(true);

            try {
                const [upRes, docsRes, typesRes, cntRes, allUpRes] = await Promise.all([
                    brochureService.getUPById(id),
                    brochureService.getBrochuresByUniversity(id),
                    brochureService.getBrochureTypes(),
                    brochureService.getBrochureCountries(),
                    brochureService.getAllBrochures()
                ]);

                const currentUni = upRes.data || upRes;
                setUniversity(currentUni);
                setDocs(docsRes.data || docsRes || []);
                setTypes(typesRes.data || typesRes || []);

                const allBrochuresData = allUpRes.data || allUpRes || [];
                setAllCountries([...new Set(allBrochuresData.map(d => d.university_program_id?.country || d._country))].filter(Boolean).map(name => ({ name })));
                setAllUniversityPrograms([...new Map(allBrochuresData.map(d => {
                    const up = d.university_program_id;
                    const id = up?._id || up?.id || d.university_program_id;
                    return [id, { _id: id, id, name: up?.name || d._upName, country: up?.country || d._country }];
                })).values()]);

                // Initialize filters with current view
                if (currentUni) {
                    setFilterCountry(currentUni.country || "");
                    setFilterUni(id);
                }
            } catch (err) {
                toast.error("Failed to fetch data");
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        };
        fetchData();
    }, [id]);

    useEffect(() => {
        if (editItem?.data) {
            setEditForm({
                title: editItem.data.title || "",
                url: (editItem.data.url && editItem.data.url.startsWith('http')) ? editItem.data.url : "",
                name: editItem.data.name || "",
                country: editItem.data.country || "",
                brochure_type_id: editItem.data.brochure_type_id?._id || editItem.data.brochure_type_id || "",
                file: null
            });
        }
    }, [editItem]);

    const confirmUpdate = async (e) => {
        if (e) e.preventDefault();
        if (!editItem) return;
        try {
            if (editItem.type === 'doc') {
                const fd = new FormData();
                fd.append('title', editForm.title);
                if (editForm.file) fd.append('file', editForm.file);
                if (editForm.url?.trim()) fd.append('url', editForm.url.trim());

                await brochureService.updateBrochure(editItem.id, fd);
                toast.success('Updated successfully');
                setEditItem(null);

                // Refresh docs for the current university
                const docsRes = await brochureService.getBrochuresByUniversity(id);
                setDocs(docsRes.data || docsRes || []);
            }
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Update failed');
        }
    };

    const confirmDelete = async (strong = false) => {
        if (!deleteItem) return;
        try {
            if (deleteItem.type === "doc") {
                await brochureService.deleteBrochure(deleteItem.id);
                setDocs(prev => prev.filter(d => d._id !== deleteItem.id));
                toast.success("Document deleted");
            }
            setDeleteItem(null);
        } catch (err) {
            toast.error("Delete failed");
        }
    };

    const handleApplyFilter = () => {
        if (!filterUni) return;
        if (filterUni === id) return;
        navigate(`/brochure/university/${filterUni}`);
    };

    if (loading && !university) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[70vh] gap-4">
                <div className="w-10 h-10 border-[3px] border-indigo-100 border-b-indigo-600 rounded-full animate-spin" />
                <p className="text-slate-400 font-bold uppercase tracking-tight text-xs">Loading...</p>
            </div>
        );
    }

    if (!university) {
        return (
            <div className="text-center py-32">
                <div className="p-6 bg-slate-50 rounded-full w-20 h-20 flex items-center justify-center mx-auto mb-6">
                    <FiInfo size={32} className="text-slate-300" />
                </div>
                <h3 className="text-xl font-bold text-slate-800">No University Data</h3>
                <button
                    onClick={() => navigate(-1)}
                    className="mt-8 px-6 py-2 bg-indigo-600 text-white rounded-lg font-bold text-sm"
                >
                    Go Back
                </button>
            </div>
        );
    }

    const filteredUnisForCountry = allUniversityPrograms.filter(u =>
        !filterCountry || u.country === filterCountry
    );

    const parentType = university.brochure_type_id?.name ||
        types.find(t => (t._id || t.id) === (university.brochure_type_id?._id || university.brochure_type_id))?.name ||
        "Other";

    return (
        <div className="min-h-screen bg-[#F8FAFC] pb-12">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
                <PageHeader
                    breadcrumbs={[
                        { label: "Dashboard", link: "/dashboard" },
                        { label: "Brochure Management", link: "/brochure/category-type" },
                        { label: university.name }
                    ]}
                />

                {refreshing && (
                    <div className="fixed top-20 right-8 z-[60] animate-in fade-in slide-in-from-top-4 duration-300">
                        <div className="bg-white/80 backdrop-blur-md border border-indigo-100 px-4 py-2 rounded-full shadow-xl flex items-center gap-3">
                            <div className="w-4 h-4 border-2 border-indigo-600/20 border-t-indigo-600 rounded-full animate-spin" />
                            <span className="text-[10px] font-black text-indigo-600 uppercase tracking-widest">Updating Data...</span>
                        </div>
                    </div>
                )}

                {/* Unified Navigator Filter Bar */}
                <div className="bg-white border border-indigo-100 rounded-2xl p-4 mb-6 shadow-sm flex flex-col md:flex-row items-end md:items-center gap-4">
                    <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Select Country</label>
                            <div className="relative group">
                                <FiGlobe className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={16} />
                                <select
                                    value={filterCountry}
                                    onChange={(e) => {
                                        setFilterCountry(e.target.value);
                                        setFilterUni(""); // Reset uni selection when country changes
                                    }}
                                    className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:bg-white transition-all appearance-none cursor-pointer"
                                >
                                    <option value="">Select Country</option>
                                    {allCountries.map(c => <option key={c._id} value={c.name}>{c.name}</option>)}
                                </select>
                                <FiChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Select University</label>
                            <div className="relative group">
                                <FiGrid className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={16} />
                                <select
                                    value={filterUni}
                                    onChange={(e) => setFilterUni(e.target.value)}
                                    className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:bg-white transition-all appearance-none cursor-pointer"
                                >
                                    <option value="">Select University</option>
                                    {filteredUnisForCountry.map(u => (
                                        <option key={u._id || u.id} value={u._id || u.id}>{u.name}</option>
                                    ))}
                                </select>
                                <FiChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
                            </div>
                        </div>
                    </div>

                    <button
                        onClick={handleApplyFilter}
                        disabled={!filterUni || filterUni === id}
                        className={`px-6 py-2 rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 transition-all shadow-lg ${!filterUni || filterUni === id
                            ? "bg-slate-100 text-slate-300 cursor-not-allowed"
                            : "bg-indigo-600 text-white hover:bg-indigo-700 shadow-indigo-200 active:scale-95"
                            }`}
                    >
                        <span>Apply Filter</span>
                    </button>
                </div>

                {/* University Info Bar */}
                <div className="bg-white border border-slate-200 rounded-2xl p-6 mb-8 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-lg flex items-center justify-center shadow-sm">
                            <FiGrid size={24} />
                        </div>
                        <div>
                            <div className="flex items-center gap-2 mb-0.5">
                                <FiGlobe className="text-slate-400" size={12} />
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{university.country}</span>
                            </div>
                            <h1 className="text-2xl font-black text-slate-800">{university.name}</h1>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <div className="px-4 py-2 bg-slate-50 border border-slate-100 rounded-lg flex flex-col">
                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">Brochure Type</span>
                            <span className="text-slate-700 font-bold text-xs">{university.brochure_type_id?.name || "General"}</span>
                        </div>
                        <div className="px-4 py-2 bg-indigo-50 border border-indigo-100 rounded-lg flex flex-col">
                            <span className="text-[9px] font-bold text-indigo-400 uppercase tracking-widest leading-none mb-1">Total Assets</span>
                            <span className="text-indigo-700 font-bold text-xs">{docs.length} Documents</span>
                        </div>
                    </div>
                </div>

                <main>
                    {docs.length === 0 ? (
                        <div className="bg-white border border-slate-200 rounded-lg p-20 text-center shadow-sm">
                            <FiFolder size={48} className="mx-auto text-slate-200 mb-4" />
                            <h3 className="text-lg font-bold text-slate-800 tracking-tight">University's repository is empty</h3>
                        </div>
                    ) : (
                        <div className="space-y-16">
                            {[...types, { name: "Other", _id: "other" }].map((type, tIdx) => {
                                const typeDocs = docs.filter(d => {
                                    const dType = d.document_type;
                                    if (dType && dType !== "general" && dType !== "Other") {
                                        return dType === type.name;
                                    }
                                    return parentType === type.name;
                                });
                                if (typeDocs.length === 0) return null;

                                return (
                                    <section key={type._id || `sect-${tIdx}`} className="space-y-8">
                                        {/* Section Boundary with Theme Accent */}
                                        <div className="flex items-center gap-4">
                                            <div className="h-8 w-1 bg-indigo-600 rounded-sm" />
                                            <h3 className="text-xl font-bold text-slate-800 tracking-tight">{type.name}</h3>
                                            <span className="bg-indigo-50 text-indigo-600 px-3 py-1 rounded border border-indigo-100 text-xs font-bold">
                                                {typeDocs.length} Total
                                            </span>
                                            <div className="flex-1 h-px bg-slate-200" />
                                        </div>

                                        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
                                            <div className="overflow-x-auto">
                                                <table className="w-full text-left border-collapse">
                                                    <thead>
                                                        <tr className="bg-slate-50 border-b border-slate-100">
                                                            <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-400 w-16">Sr. No.</th>
                                                            <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-400 w-32">Date</th>
                                                            <th className="px-6 py-3 text-[10px] font-black uppercase tracking-widest text-slate-400">Title</th>
                                                            <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-400 w-40 text-center">File</th>
                                                            <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-400 w-32 text-center">Url</th>
                                                            <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-400 w-32 text-center">Action</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100">
                                                        {typeDocs.map((doc, idx) => {
                                                            const isExternalUrl = doc.url && doc.url.startsWith('http');
                                                            const fileUrl = isExternalUrl
                                                                ? doc.url
                                                                : doc.fileUrl
                                                                    ? `${import.meta.env.VITE_API_URL?.replace("/api", "")}/uploads${doc.fileUrl}`
                                                                    : null;
                                                            const date = doc.createdAt ? new Date(doc.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }) : "—";

                                                            return (
                                                                <tr key={doc._id} className="hover:bg-indigo-50/30 transition-colors group">
                                                                    <td className="px-4 py-4 text-xs font-bold text-slate-400">{String(idx + 1).padStart(2, '0')}</td>
                                                                    <td className="px-4 py-4">
                                                                        <div className="flex items-center gap-2 text-slate-500 text-xs">
                                                                            <FiClock size={12} className="text-slate-300" />
                                                                            <span className="font-medium">{date}</span>
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-6 py-4">
                                                                        <span className="text-sm font-bold text-slate-700 group-hover:text-indigo-600 transition-colors leading-snug line-clamp-1">
                                                                            {doc.title || doc.name}
                                                                        </span>
                                                                    </td>
                                                                    <td className="px-4 py-4">
                                                                        <div className="flex items-center justify-center gap-2">
                                                                            {fileUrl ? (
                                                                                <>
                                                                                    <a
                                                                                        href={fileUrl}
                                                                                        target="_blank"
                                                                                        rel="noopener noreferrer"
                                                                                        className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-600 hover:text-white transition-all shadow-sm"
                                                                                        title="View"
                                                                                    >
                                                                                        <FiEye size={14} />
                                                                                    </a>
                                                                                    {!isExternalUrl && (
                                                                                        <a
                                                                                            href={fileUrl}
                                                                                            download
                                                                                            className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-emerald-600 hover:text-white transition-all shadow-sm"
                                                                                            title="Download"
                                                                                        >
                                                                                            <FiDownload size={14} />
                                                                                        </a>
                                                                                    )}
                                                                                </>
                                                                            ) : (
                                                                                <span className="text-[10px] font-bold text-slate-300 italic">No File</span>
                                                                            )}
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-4 py-4">
                                                                        <div className="flex justify-center">
                                                                            {fileUrl ? (
                                                                                <button
                                                                                    onClick={() => {
                                                                                        const toCopy = isExternalUrl ? doc.url : fileUrl;
                                                                                        navigator.clipboard.writeText(toCopy);
                                                                                        toast.success("Link Copied");
                                                                                    }}
                                                                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all border border-slate-100 hover:border-indigo-100 text-[10px] font-bold"
                                                                                    title="Copy URL"
                                                                                >
                                                                                    <FiCopy size={13} />
                                                                                    <span>Copy URL</span>
                                                                                </button>
                                                                            ) : (
                                                                                <span className="text-[10px] font-bold text-slate-300">—</span>
                                                                            )}
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-4 py-4">
                                                                        <div className="flex justify-center gap-2 transition-opacity">
                                                                            <button
                                                                                onClick={() => setEditItem({ type: "doc", id: doc._id, data: doc })}
                                                                                className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                                                                                title="Edit"
                                                                            >
                                                                                <FiEdit size={14} />
                                                                            </button>
                                                                            {isAdmin && (
                                                                                <button
                                                                                    onClick={() => setDeleteItem({ type: "doc", id: doc._id, label: doc.title || doc.name })}
                                                                                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                                                                                    title="Delete"
                                                                                >
                                                                                    <FiTrash2 size={14} />
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    </section>
                                );
                            })}
                        </div>
                    )}
                </main>
            </div>

            {/* ── Edit Modal ── */}
            <Dialog open={!!editItem} onOpenChange={o => !o && setEditItem(null)}>
                <DialogContent className="rounded-lg sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle className="text-xl font-bold text-slate-900">Edit {editItem?.type === 'type' ? 'Document Type' : 'Document'}</DialogTitle>
                        <div className="sr-only">
                            <DialogDescription>Modify the details of the selected item.</DialogDescription>
                        </div>
                    </DialogHeader>
                    <form onSubmit={confirmUpdate} className="space-y-4 py-4">
                        {editItem?.type === 'doc' && (
                            <div className="space-y-4">
                                <div>
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1.5 block">Title</label>
                                    <input
                                        type="text"
                                        value={editForm.title}
                                        onChange={e => setEditForm(p => ({ ...p, title: e.target.value }))}
                                        className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:bg-white transition-all"
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1.5 block">
                                        Replace Physical File <span className="text-slate-300 font-normal lowercase">(leave empty to keep)</span>
                                    </label>
                                    <div className="relative">
                                        <input
                                            ref={editFileRef}
                                            type="file"
                                            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.rtf,image/*,video/*"
                                            onChange={e => setEditForm(p => ({ ...p, file: e.target.files[0] }))}
                                            className="absolute inset-0 opacity-0 cursor-pointer z-10"
                                        />
                                        <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-sm font-bold transition-all ${editForm.file ? 'bg-indigo-50 border-indigo-300 text-indigo-700' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                                            <FiFile size={16} />
                                            <span className="truncate flex-1">{editForm.file?.name || 'Choose new file...'}</span>
                                            {editForm.file && <div className="w-2 h-2 bg-indigo-500 rounded-full animate-pulse" />}
                                        </div>
                                    </div>
                                </div>
                                <div>
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1.5 block">
                                        External Document URL <span className="text-slate-300 font-normal lowercase">(replaces existing URL if provided)</span>
                                    </label>
                                    <input
                                        type="url"
                                        value={editForm.url}
                                        onChange={e => setEditForm(p => ({ ...p, url: e.target.value }))}
                                        className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:bg-white transition-all"
                                        placeholder="https://example.com/document.pdf"
                                    />
                                </div>
                            </div>
                        )}
                        <DialogFooter className="gap-2 sm:gap-0 mt-6 pt-4 border-t border-slate-50">
                            <button
                                type="button"
                                onClick={() => setEditItem(null)}
                                className="px-6 py-2 border border-slate-200 rounded-xl text-xs font-black uppercase tracking-widest text-slate-400 hover:bg-slate-50 transition-all active:scale-95"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="px-6 py-2 bg-indigo-600 text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-200 active:scale-95"
                            >
                                <span>Save Changes</span>
                            </button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* ── Delete Confirm Dialog ── */}
            <AlertDialog open={!!deleteItem} onOpenChange={o => { if (!o) { setDeleteItem(null); setShowStrongWarning(false); } }}>
                <AlertDialogContent className="rounded-2xl max-w-md border-none shadow-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-3 text-rose-600 text-xl font-black">
                            <div className="p-2 bg-rose-50 rounded-lg"><FiTrash2 size={20} /></div>
                            <span>Confirm Delete</span>
                        </AlertDialogTitle>
                        <AlertDialogDescription className="pt-4 text-slate-500 font-medium leading-relaxed">
                            Are you sure you want to delete <strong className="text-slate-800 font-black">"{deleteItem?.label}"</strong>? This action will permanently remove the record and any associated files.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-8 gap-3 sm:gap-0">
                        <AlertDialogCancel className="rounded-xl border-slate-200 text-xs font-black uppercase tracking-widest h-11 px-6">Cancel</AlertDialogCancel>
                        <button
                            onClick={() => confirmDelete(false)}
                            className="px-8 py-2.5 bg-rose-600 text-white rounded-xl hover:bg-rose-700 text-xs font-black uppercase tracking-widest transition-all active:scale-95 shadow-lg shadow-rose-200 flex items-center justify-center"
                        >
                            Delete Now
                        </button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default BrochureUniversityDetail;
