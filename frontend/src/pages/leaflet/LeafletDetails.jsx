import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { leafletService } from "../../services/leafletService";
import { brochureService } from "../../services/brochureService";
import {
    FiGlobe, FiFileText, FiFolder, FiInfo, FiClock, FiGrid, FiDownload, FiTrash2, FiEdit, FiEye, FiChevronDown, FiUploadCloud, FiExternalLink, FiCopy
} from "react-icons/fi";
import { useToast } from "../../components/ui/toast";
import PageHeader from "../../components/layout/PageHeader";
import { getFullUrl } from "../../utils/helpers";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../../components/ui/alert-dialog";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "../../components/ui/dialog";

const LeafletDetails = () => {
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

    // Global Filter State
    const [allCountries, setAllCountries] = useState([]);
    const [allUniversityPrograms, setAllUniversityPrograms] = useState([]);
    const [filterCountry, setFilterCountry] = useState("");
    const [filterUni, setFilterUni] = useState("");

    // -- Edit / Delete --
    const [deleteItem, setDeleteItem] = useState(null); // {type, id, label}
    const [editItem, setEditItem] = useState(null); // { type, id, name, data }
    const [editForm, setEditForm] = useState({ name: "", title: "", file: null, url: "" });
    const editFileRef = React.useRef(null);

    // Sync editForm when editItem changes
    useEffect(() => {
        if (editItem) {
            setEditForm({
                name: editItem.name || "",
                title: editItem.data?.title || "",
                url: (editItem.data?.url && editItem.data.url.startsWith("http")) ? editItem.data.url : "",
                file: null,
            });
            if (editFileRef.current) editFileRef.current.value = "";
        }
    }, [editItem]);

    const confirmUpdate = async (e) => {
        if (e) e.preventDefault();
        if (!editItem) return;
        try {
            const fd = new FormData();
            fd.append('title', editForm.title);
            if (editForm.file) fd.append('file', editForm.file);
            if (editForm.url?.trim()) fd.append('url', editForm.url.trim());
            await leafletService.updateLeaflet(editItem.id, fd);

            toast.success('Updated successfully');
            setEditItem(null);
            fetchData();
        } catch (err) { toast.error(err?.response?.data?.message || 'Update failed'); }
    };

    const confirmDelete = async () => {
        if (!deleteItem) return;
        try {
            await leafletService.deleteLeaflet(deleteItem.id);
            toast.success("Deleted successfully");
            fetchData();
        } catch (err) { toast.error(err?.response?.data?.message || "Delete failed"); }
        finally { setDeleteItem(null); }
    };

    const fetchData = async () => {
        if (!university) setLoading(true);
        else setRefreshing(true);

        try {
            const [upRes, docsRes, typesRes, cntRes, allUpRes] = await Promise.all([
                brochureService.getUPById(id),
                leafletService.getLeafletsByUniversity(id),
                leafletService.getLeafletTypes(),
                brochureService.getBrochureCountries(), // Shared countries
                leafletService.getAllLeaflets() // Only universities with leaflets
            ]);

            const currentUni = upRes.data || upRes;
            setUniversity(currentUni);
            setDocs(docsRes.data || docsRes || []);
            setTypes(typesRes.data || typesRes || []);

            const allLeafletsData = allUpRes.data || allUpRes || [];
            setAllCountries([...new Set(allLeafletsData.map(d => d.university_program_id?.country || d._country))].filter(Boolean).map(name => ({ name })));
            setAllUniversityPrograms([...new Map(allLeafletsData.map(d => {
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

    useEffect(() => {
        fetchData();
    }, [id]);

    const handleApplyFilter = () => {
        if (!filterUni) return;
        if (filterUni === id) return;
        navigate(`/leaflets/university/${filterUni}`);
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

    return (
        <div className="min-h-screen bg-[#F8FAFC] pb-12">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
                <PageHeader
                    breadcrumbs={[
                        { label: "Dashboard", link: "/dashboard" },
                        { label: "Leaflet Management", link: "/leaflets" },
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

                {/* Navigator Filter Bar */}
                <div className="bg-white border border-indigo-100 rounded-2xl p-4 mb-6 shadow-sm flex flex-col md:flex-row items-end md:items-center gap-4 transition-all hover:shadow-md">
                    <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5 px-1">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Select Country</label>
                            <div className="relative group">
                                <FiGlobe className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={16} />
                                <select
                                    value={filterCountry}
                                    onChange={(e) => {
                                        setFilterCountry(e.target.value);
                                        setFilterUni("");
                                    }}
                                    className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:bg-white transition-all appearance-none cursor-pointer"
                                >
                                    <option value="">Select Country</option>
                                    {allCountries.map(c => <option key={c._id || c.name} value={c.name}>{c.name}</option>)}
                                </select>
                                <FiChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none group-hover:text-indigo-500 transition-colors" size={16} />
                            </div>
                        </div>

                        <div className="space-y-1.5 px-1">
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
                                <FiChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none group-hover:text-indigo-500 transition-colors" size={16} />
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
                        <div className="px-4 py-2 bg-indigo-50 border border-indigo-100 rounded-lg flex flex-col">
                            <span className="text-[9px] font-bold text-indigo-400 uppercase tracking-widest leading-none mb-1">Total Assets</span>
                            <span className="text-indigo-700 font-bold text-xs">{docs.length} Documents</span>
                        </div>
                    </div>
                </div>

                <main>
                    {docs.length === 0 ? (
                        <div className="bg-white border border-slate-200 rounded-3xl p-20 text-center shadow-sm">
                            <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
                                <FiFolder size={48} className="text-slate-200" />
                            </div>
                            <h3 className="text-xl font-black text-slate-800 tracking-tight">University's repository is empty</h3>
                            <p className="text-slate-400 font-medium mt-2">There are no leaflets currently published for this institution.</p>
                        </div>
                    ) : (
                        <div className="space-y-12">
                            {[...types, { name: "Other", _id: "other" }].map((type, tIdx) => {
                                const typeDocs = docs.filter(d => {
                                    if (type._id === "other") {
                                        return !d.leaflet_type_id;
                                    }
                                    return (d.leaflet_type_id?._id || d.leaflet_type_id) === type._id;
                                });
                                if (typeDocs.length === 0) return null;

                                return (
                                    <section key={type._id || `sect-${tIdx}`} className="space-y-6">
                                        <div className="flex items-center gap-4">
                                            <div className="h-8 w-1.5 bg-indigo-600 rounded-full" />
                                            <h3 className="text-xl font-black text-slate-800 tracking-tight">{type.name}</h3>
                                            <span className="bg-indigo-50 text-indigo-600 px-3 py-1 rounded-full border border-indigo-100 text-xs font-black uppercase tracking-widest italic">
                                                {typeDocs.length} Assets
                                            </span>
                                            <div className="flex-1 h-px bg-slate-100" />
                                        </div>

                                        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                                            <div className="overflow-x-auto no-scrollbar">
                                                <table className="w-full text-left border-collapse min-w-max">
                                                    <thead>
                                                        <tr className="bg-slate-50/50 border-b border-slate-100">
                                                            <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 w-16">Sr. No.</th>
                                                            <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 w-40">Date</th>
                                                            <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Document Title</th>
                                                            <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 w-44 text-center">File</th>
                                                            <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 w-32 text-center">Url</th>
                                                            <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 w-40 text-center">Action</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-50">
                                                        {typeDocs.map((doc, idx) => {
                                                            const localFile = doc.fileUrl ? getFullUrl(doc.fileUrl) : null;
                                                            const externalUrl = (doc.url && doc.url.startsWith('http')) ? doc.url : null;
                                                            const fileUrl = localFile || externalUrl;
                                                            const date = doc.createdAt ? new Date(doc.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }) : "—";

                                                            return (
                                                                <tr key={doc._id} className="hover:bg-indigo-50/20 transition-all border-l-4 border-l-transparent hover:border-l-indigo-600 group">
                                                                    <td className="px-6 py-5 text-xs font-black text-slate-300">{String(idx + 1).padStart(2, '0')}</td>
                                                                    <td className="px-6 py-5">
                                                                        <div className="flex items-center gap-2 text-slate-500 text-xs">
                                                                            <FiClock size={12} className="text-indigo-400" />
                                                                            <span className="font-bold">{date}</span>
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-6 py-5">
                                                                        <span className="text-sm font-black text-slate-700 group-hover:text-indigo-600 transition-colors leading-tight">
                                                                            {doc.title || doc.name}
                                                                        </span>
                                                                    </td>
                                                                    <td className="px-6 py-5">
                                                                        <div className="flex items-center justify-center gap-2">
                                                                            {localFile ? (
                                                                                <>
                                                                                    <a
                                                                                        href={localFile}
                                                                                        target="_blank"
                                                                                        rel="noopener noreferrer"
                                                                                        className="p-2 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-600 hover:text-white transition-all shadow-sm"
                                                                                        title="View Document"
                                                                                    >
                                                                                        <FiEye size={16} />
                                                                                    </a>
                                                                                    <a
                                                                                        href={localFile}
                                                                                        download
                                                                                        className="p-2 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-600 hover:text-white transition-all shadow-sm"
                                                                                        title="Download Asset"
                                                                                    >
                                                                                        <FiDownload size={16} />
                                                                                    </a>
                                                                                </>
                                                                            ) : (
                                                                                <span className="text-[10px] font-black text-slate-300 italic uppercase">No Physical File</span>
                                                                            )}
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-6 py-5">
                                                                        <div className="flex items-center justify-center gap-2">
                                                                            {externalUrl ? (
                                                                                <>
                                                                                    <a
                                                                                        href={externalUrl}
                                                                                        target="_blank"
                                                                                        rel="noopener noreferrer"
                                                                                        className="p-2 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-600 hover:text-white transition-all shadow-sm"
                                                                                        title="Open URL"
                                                                                    >
                                                                                        <FiExternalLink size={16} />
                                                                                    </a>
                                                                                    <button
                                                                                        onClick={async () => {
                                                                                            try {
                                                                                                await navigator.clipboard.writeText(externalUrl);
                                                                                                toast.success("URL copied");
                                                                                            } catch {
                                                                                                toast.error("Failed to copy URL");
                                                                                            }
                                                                                        }}
                                                                                        className="p-2 bg-slate-50 text-slate-500 rounded-xl hover:bg-slate-100 transition-all shadow-sm"
                                                                                        title="Copy URL"
                                                                                    >
                                                                                        <FiCopy size={16} />
                                                                                    </button>
                                                                                </>
                                                                            ) : (
                                                                                <span className="text-[10px] font-black text-slate-300 italic uppercase">No URL</span>
                                                                            )}
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-6 py-5">
                                                                        <div className="flex justify-center gap-2">
                                                                            {isAdmin && (
                                                                                <>
                                                                                    <button
                                                                                        onClick={() => setEditItem({ type: 'doc', id: doc._id, name: doc.title, data: doc })}
                                                                                        className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all shadow-sm hover:shadow-md"
                                                                                        title="Edit Leaflet"
                                                                                    >
                                                                                        <FiEdit size={16} />
                                                                                    </button>
                                                                                    <button
                                                                                        onClick={() => setDeleteItem({ type: 'doc', id: doc._id, label: doc.title })}
                                                                                        className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all shadow-sm hover:shadow-md"
                                                                                        title="Delete Leaflet"
                                                                                    >
                                                                                        <FiTrash2 size={16} />
                                                                                    </button>
                                                                                </>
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

                {/* -- Unified Modals -- */}

                {/* Edit Dialog */}
                <Dialog open={!!editItem} onOpenChange={(open) => !open && setEditItem(null)}>
                    <DialogContent className="sm:max-w-[500px] p-0 overflow-hidden rounded-3xl border-none shadow-2xl">
                        <DialogHeader className="p-8 bg-slate-50 border-b border-slate-100">
                            <DialogTitle className="text-2xl font-black text-slate-800 flex items-center gap-3">
                                <div className="p-2 bg-indigo-100 text-indigo-600 rounded-xl">
                                    <FiEdit size={20} />
                                </div>
                                Edit Document
                            </DialogTitle>
                            <DialogDescription className="text-slate-400 font-bold text-xs uppercase tracking-[0.2em]">
                                {editItem?.name || 'Updating leaflet metadata...'}
                            </DialogDescription>
                        </DialogHeader>

                        <form onSubmit={confirmUpdate} className="p-8 space-y-6">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Document Title</label>
                                <div className="relative group">
                                    <FiFileText className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={18} />
                                    <input
                                        type="text"
                                        value={editForm.title}
                                        onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                                        className="w-full pl-12 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl font-black text-slate-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:bg-white transition-all text-sm"
                                        placeholder="Enter document title..."
                                        required
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Replace Physical File (Optional)</label>
                                <div className="relative group">
                                    <input
                                        type="file"
                                        ref={editFileRef}
                                        onChange={(e) => setEditForm({ ...editForm, file: e.target.files[0] })}
                                        className="absolute inset-0 opacity-0 cursor-pointer z-10"
                                    />
                                    <div className={`flex items-center gap-4 px-5 py-4 bg-slate-50 border-2 border-dashed rounded-2xl transition-all ${editForm.file ? 'border-indigo-400 bg-indigo-50/50' : 'border-slate-200'}`}>
                                        <div className={`p-2 rounded-xl ${editForm.file ? 'bg-indigo-100 text-indigo-600' : 'bg-white text-slate-400 shadow-sm'}`}>
                                            <FiUploadCloud size={20} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className={`text-sm truncate font-black ${editForm.file ? 'text-indigo-700' : 'text-slate-500'}`}>
                                                {editForm.file ? editForm.file.name : 'Click to browse assets'}
                                            </p>
                                            {!editForm.file && <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight mt-0.5 whitespace-nowrap">PDF, DOCX, Images, etc.</p>}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">External URL (Optional)</label>
                                <div className="relative group">
                                    <FiExternalLink className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={18} />
                                    <input
                                        type="url"
                                        value={editForm.url}
                                        onChange={(e) => setEditForm({ ...editForm, url: e.target.value })}
                                        className="w-full pl-12 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl font-black text-slate-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:bg-white transition-all text-sm"
                                        placeholder="https://example.com/document.pdf"
                                    />
                                </div>
                            </div>


                            <DialogFooter className="pt-6 flex flex-col sm:flex-row gap-3">
                                <button
                                    type="button"
                                    onClick={() => setEditItem(null)}
                                    className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-2xl font-black text-xs uppercase tracking-[0.2em] hover:bg-slate-200 transition-all active:scale-95"
                                >
                                    Disregard
                                </button>
                                <button
                                    type="submit"
                                    className="flex-1 py-4 bg-indigo-600 text-white rounded-2xl font-black text-xs uppercase tracking-[0.2em] hover:bg-indigo-700 shadow-xl shadow-indigo-100 transition-all active:scale-95 flex items-center justify-center gap-2"
                                >
                                    Update Leaflet
                                </button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>

                {/* Delete Alert Dialog */}
                <AlertDialog open={!!deleteItem} onOpenChange={(open) => !open && setDeleteItem(null)}>
                    <AlertDialogContent className="rounded-3xl border-none shadow-2xl p-0 overflow-hidden max-w-[440px]">
                        <div className="p-10 text-center bg-white">
                            <div className="w-20 h-20 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-8 shadow-sm border border-rose-100 ring-8 ring-rose-50/50">
                                <FiTrash2 size={36} />
                            </div>
                            <AlertDialogHeader>
                                <AlertDialogTitle className="text-2xl font-black text-slate-800 text-center uppercase tracking-tight">Irreversible Action</AlertDialogTitle>
                                <AlertDialogDescription className="text-slate-500 font-bold text-center mt-3 px-2 leading-relaxed text-sm">
                                    You are about to purge <span className="text-slate-900 font-black italic underline decoration-rose-300 decoration-2">"{deleteItem?.label}"</span> from the repository. This cannot be recovered.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <div className="flex flex-col sm:flex-row gap-4 mt-10">
                                <AlertDialogCancel className="border-none bg-slate-100 text-slate-600 rounded-2xl font-black text-xs uppercase tracking-[0.2em] py-7 hover:bg-slate-200 transition-all flex-1 order-2 sm:order-1 active:scale-95 shadow-sm">
                                    No, Keep Asset
                                </AlertDialogCancel>
                                <AlertDialogAction
                                    onClick={confirmDelete}
                                    className="border-none bg-rose-600 text-white rounded-2xl font-black text-xs uppercase tracking-[0.2em] py-7 hover:bg-rose-700 shadow-xl shadow-rose-100 transition-all flex-1 order-1 sm:order-2 active:scale-95"
                                >
                                    Yes, Purge
                                </AlertDialogAction>
                            </div>
                        </div>
                    </AlertDialogContent>
                </AlertDialog>
            </div>
        </div>
    );
};

export default LeafletDetails;
