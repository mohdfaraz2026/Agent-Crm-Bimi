import React, { useState, useEffect, useMemo } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { leafletService } from "../../services/leafletService";
import { brochureService } from "../../services/brochureService";
import {
    FiGlobe, FiLayers, FiPlus, FiUploadCloud,
    FiCheckCircle, FiChevronRight, FiX,
    FiTrash2, FiEdit, FiEye, FiFile, FiUsers,
    FiRefreshCw, FiAlignLeft, FiDownload, FiCopy,
    FiSearch, FiFileText, FiChevronDown, FiDatabase
} from "react-icons/fi";
import PageHeader from "../../components/layout/PageHeader";
import { useToast } from "../../components/ui/toast";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../../components/ui/alert-dialog";

const SIDEBAR_ITEMS = [
    { id: "type", label: "Document Type", icon: <FiLayers />, color: "purple" },
    { id: "upload", label: "Upload Doc", icon: <FiUploadCloud />, color: "amber" },
];

const LeafLetType = () => {
    const toast = useToast();
    const navigate = useNavigate();
    const { user } = useSelector((s) => s.auth);
    const isAdmin = user?.role === "SUPER_ADMIN" || user?.role === "ADMIN";

    // -- Tab & Sidebar state --
    const [activeTab, setActiveTab] = useState("forms"); // forms | viewall
    const [activeSidebar, setActiveSidebar] = useState("type");

    // -- Data --
    const [stats, setStats] = useState({});
    const [types, setTypes] = useState([]);
    const [allDocs, setAllDocs] = useState([]);
    const [loadingInit, setLoadingInit] = useState(true);

    // -- Cascading Dropdown States (Upload Form) --
    const [cpCountries, setCpCountries] = useState([]);
    const [cpUniversities, setCpUniversities] = useState([]);
    const [loadingCpCountries, setLoadingCpCountries] = useState(false);
    const [loadingUnis, setLoadingUnis] = useState(false);
    const [uploadCascade, setUploadCascade] = useState({ country: "", universityId: "", universityName: "", type: "" });
    const [uploadFields, setUploadFields] = useState({ title: "", file: null, url: "" });
    const [uploading, setUploading] = useState(false);

    // -- View All Filters --
    const [countryFilter, setCountryFilter] = useState("");
    const [universityFilter, setUniversityFilter] = useState("");

    // -- Edit / Delete --
    const [deleteItem, setDeleteItem] = useState(null); // {type, id, label}
    const [editItem, setEditItem] = useState(null); // { type, id, name, data }
    const [editForm, setEditForm] = useState({ name: "", title: "" });

    // Sync editForm when editItem changes
    useEffect(() => {
        if (editItem) {
            setEditForm({
                name: editItem.name || "",
                title: editItem.data?.title || "",
            });
        }
    }, [editItem]);

    useEffect(() => { fetchAll(); }, []);

    // Fetch countries from Brochure service (reusing the same API source)
    useEffect(() => {
        const loadCpCountries = async () => {
            setLoadingCpCountries(true);
            try {
                const res = await brochureService.getCustomProgramCountries();
                setCpCountries(res?.data || res || []);
            } catch { toast.error("Failed to load countries"); }
            finally { setLoadingCpCountries(false); }
        };
        loadCpCountries();
    }, []);

    // Fetch universities when country changes
    useEffect(() => {
        if (uploadCascade.country) {
            const loadUnis = async () => {
                setLoadingUnis(true);
                try {
                    const res = await brochureService.getCustomProgramUniversities(uploadCascade.country);
                    setCpUniversities(res?.data || res || []);
                } catch { toast.error("Failed to load universities"); }
                finally { setLoadingUnis(false); }
            };
            loadUnis();
        } else {
            setCpUniversities([]);
        }
    }, [uploadCascade.country]);

    const fetchAll = async () => {
        try {
            const [statsRes, typesRes, docsRes] = await Promise.all([
                leafletService.getStats(),
                leafletService.getLeafletTypes(),
                leafletService.getAllLeaflets(),
            ]);
            setStats(statsRes?.data || {});
            setTypes(typesRes?.data || typesRes || []);
            setAllDocs(docsRes?.data || docsRes || []);
        } catch { toast.error("Failed to load data"); }
        finally { setLoadingInit(false); }
    };

    const handleCreateType = async (e) => {
        e.preventDefault();
        const typeName = e.target.typeName.value;
        if (!typeName.trim()) return;
        try {
            await leafletService.createLeafletType({ name: typeName.trim() });
            toast.success("Document Type added");
            e.target.reset();
            await fetchAll();
        } catch (err) { toast.error(err?.response?.data?.message || "Failed"); }
    };

    const selectedUpId = useMemo(() => {
        if (!uploadCascade.universityId || !uploadCascade.type) return null;
        return `custom_uni_${uploadCascade.universityId}`;
    }, [uploadCascade]);

    const handleUpload = async (e) => {
        e.preventDefault();
        if (!uploadFields.file && !uploadFields.url.trim()) {
            toast.error("Please attach a file or enter a URL");
            return;
        }

        const upId = selectedUpId;
        if (!upId) {
            toast.error("Please select a university and type");
            return;
        }

        setUploading(true);
        try {
            const fd = new FormData();
            fd.append("title", uploadFields.title || uploadFields.file?.name || "Document");
            if (uploadFields.file) fd.append("file", uploadFields.file);
            if (uploadFields.url.trim()) fd.append("url", uploadFields.url.trim());

            const typeObj = types.find(t => (t._id || t.id) === uploadCascade.type);
            if (typeObj) {
                fd.append("document_type", typeObj.name);
                fd.append("leaflet_type_id", typeObj._id || typeObj.id);
            }

            fd.append("upName", uploadCascade.universityName);
            fd.append("upCountry", uploadCascade.country);

            await leafletService.createLeaflet(upId, fd);
            toast.success("Document uploaded");
            setUploadFields({ title: "", file: null, url: "" });
            setUploadCascade({ country: "", universityId: "", universityName: "", type: "" });
            const fi = document.getElementById("main-file-upload");
            if (fi) fi.value = "";
            await fetchAll();
        } catch { toast.error("Upload failed"); }
        finally { setUploading(false); }
    };

    const confirmDelete = async () => {
        if (!deleteItem) return;
        try {
            if (deleteItem.type === "type") await leafletService.deleteLeafletType(deleteItem.id);
            else if (deleteItem.type === "doc") await leafletService.deleteLeaflet(deleteItem.id);
            toast.success("Deleted successfully");
            await fetchAll();
        } catch (err) { toast.error(err?.response?.data?.message || "Delete failed"); }
        finally { setDeleteItem(null); }
    };

    const confirmUpdate = async (e) => {
        if (e) e.preventDefault();
        if (!editItem) return;
        try {
            if (editItem.type === "type") await leafletService.updateLeafletType(editItem.id, { name: editForm.name });
            else if (editItem.type === "doc") await leafletService.updateLeaflet(editItem.id, { title: editForm.title });
            toast.success("Updated successfully");
            setEditItem(null);
            await fetchAll();
        } catch (err) { toast.error(err?.response?.data?.message || "Update failed"); }
    };

    // Filtered recent docs for the "Recent Uploads" table
    const filteredRecentDocs = useMemo(() => {
        let docs = [...allDocs];
        if (activeSidebar === "upload") {
            if (uploadCascade.country) {
                docs = docs.filter(d => (d.university_program_id?.country || d._country) === uploadCascade.country);
            }
            if (uploadCascade.universityName) {
                docs = docs.filter(d => (d.university_program_id?.name || d._upName) === uploadCascade.universityName);
            }
            if (uploadCascade.type) {
                const tn = types.find(t => (t._id || t.id) === uploadCascade.type)?.name;
                if (tn) docs = docs.filter(d => d.document_type === tn);
            }
        }
        return docs.slice(0, 20);
    }, [allDocs, uploadCascade, activeSidebar, types]);

    // Derive country → university grouping for View All tab
    const universitiesByCountry = useMemo(() => {
        const map = {};
        allDocs.forEach(doc => {
            const country = doc.university_program_id?.country || doc._upCountry || "Others";
            const uni = doc.university_program_id?.name || doc._upName || "Unknown University";
            const uniId = doc.university_program_id?._id || doc.university_program_id || null;

            if (!map[country]) map[country] = {};
            if (!map[country][uni]) {
                map[country][uni] = {
                    id: uniId,
                    docs: []
                };
            }
            map[country][uni].docs.push(doc);
        });

        const result = {};
        Object.keys(map).sort().forEach(country => {
            result[country] = map[country];
        });
        return result;
    }, [allDocs]);

    if (loadingInit) return (
        <div className="flex justify-center items-center min-h-[60vh]">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600" />
        </div>
    );

    return (
        <div className="p-4 md:p-6 bg-[#f8fafc] min-h-screen">
            <PageHeader breadcrumbs={[{ label: "Dashboard", link: "/dashboard" }, { label: "Leaflet Management" }]} />

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-black text-slate-900">Leaflet Management</h1>
                    <p className="text-slate-400 text-sm">Organize and Store Marketing Materials</p>
                </div>
                <button onClick={fetchAll} className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-slate-500 hover:bg-slate-50 text-sm font-semibold shadow-sm">
                    <FiRefreshCw size={13} /> Refresh
                </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-6">
                {[
                    { label: "Doc Types", value: types.length, icon: <FiLayers />, color: "purple" },
                    { label: "Total Leaflets", value: allDocs.length, icon: <FiFile />, color: "emerald" },
                    { label: "Countries", value: Object.keys(universitiesByCountry).length, icon: <FiGlobe />, color: "blue" },
                ].map(({ label, value, icon, color }) => (
                    <StatCard key={label} label={label} value={value} icon={icon} color={color} />
                ))}
            </div>

            <div className="flex gap-1 bg-white border border-slate-200 rounded-lg p-1 mb-6 w-full sm:w-fit overflow-x-auto shadow-sm no-scrollbar">
                {[
                    { id: "forms", label: "Forms", icon: <FiAlignLeft size={14} /> },
                    { id: "viewall", label: "View All", icon: <FiEye size={14} /> },
                ].map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${activeTab === tab.id
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-slate-500 hover:text-slate-800"
                            }`}
                    >
                        {tab.icon} {tab.label}
                    </button>
                ))}
            </div>

            {activeTab === "forms" && (
                <div className="flex flex-col lg:flex-row gap-5 min-h-[500px]">
                    <div className="w-full lg:w-56 flex-shrink-0">
                        <div className="bg-white rounded-lg border border-slate-100 shadow-sm overflow-hidden flex lg:flex-col overflow-x-auto no-scrollbar">
                            {SIDEBAR_ITEMS.map((item) => (
                                <button
                                    key={item.id}
                                    onClick={() => setActiveSidebar(item.id)}
                                    className={`lg:w-full flex items-center gap-3 px-4 py-3.5 text-sm font-semibold transition-all border-b-2 lg:border-b-0 lg:border-l-4 whitespace-nowrap ${activeSidebar === item.id
                                        ? "border-indigo-600 bg-indigo-50 text-indigo-700 font-bold"
                                        : "border-transparent text-slate-600 hover:bg-slate-50"
                                        }`}
                                >
                                    <span className={`p-1.5 rounded-lg bg-${item.color}-50 text-${item.color}-600`}>{item.icon}</span>
                                    <span>{item.label}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex-1 bg-white rounded-lg border border-slate-100 shadow-sm p-6">
                        {activeSidebar === "type" && (
                            <FormSection title="Add Document Type" icon={<FiLayers />}>
                                <form onSubmit={handleCreateType} className="flex flex-col sm:flex-row gap-3 mb-6">
                                    <input name="typeName" type="text" placeholder="e.g. Marketing Guide, Visa Document..."
                                        className="flex-1 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20" />
                                    <button type="submit" className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg font-bold text-sm hover:bg-indigo-700 flex items-center justify-center gap-1">
                                        <FiPlus size={14} /> Add
                                    </button>
                                </form>
                                <div className="overflow-x-auto rounded-lg border border-slate-100">
                                    <table className="w-full text-sm text-left">
                                        <thead className="bg-slate-50">
                                            <tr>
                                                <th className="px-4 py-3 text-[10px] font-black uppercase text-slate-400">#</th>
                                                <th className="px-4 py-3 text-[10px] font-black uppercase text-slate-400">Type Name</th>
                                                <th className="px-4 py-3 text-[10px] font-black uppercase text-slate-400">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-50">
                                            {types.map((t, i) => (
                                                <tr key={t._id} className="hover:bg-slate-50/50">
                                                    <td className="px-4 py-3">{i + 1}</td>
                                                    <td className="px-4 py-3 font-semibold">{t.name}</td>
                                                    <td className="px-4 py-3">
                                                        <div className="flex gap-1">
                                                            <button onClick={() => setEditItem({ type: "type", id: t._id, name: t.name })} className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"><FiEdit size={13} /></button>
                                                            <button onClick={() => setDeleteItem({ type: "type", id: t._id, label: t.name })} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><FiTrash2 size={13} /></button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                            {types.length === 0 && (
                                                <tr><td colSpan="3" className="px-4 py-8 text-center text-slate-400">No document types found</td></tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </FormSection>
                        )}

                        {activeSidebar === "upload" && (
                            <FormSection title="Upload Document" icon={<FiUploadCloud />}>
                                <form onSubmit={handleUpload} className="space-y-5">
                                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                                        <div>
                                            <label className="text-[10px] font-black uppercase text-slate-400 mb-1 block">Country</label>
                                            <select value={uploadCascade.country}
                                                onChange={e => setUploadCascade({ country: e.target.value, universityId: "", universityName: "", type: "" })}
                                                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                                                <option value="">Select Country</option>
                                                {cpCountries.map(c => <option key={c} value={c}>{c}</option>)}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-[10px] font-black uppercase text-slate-400 mb-1 block">University</label>
                                            <select value={uploadCascade.universityId}
                                                onChange={e => {
                                                    const uni = cpUniversities.find(u => (u._id || u.id) === e.target.value);
                                                    setUploadCascade(p => ({ ...p, universityId: e.target.value, universityName: uni?.university_name || "" }));
                                                }}
                                                disabled={!uploadCascade.country || loadingUnis}
                                                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                                                <option value="">Select University</option>
                                                {cpUniversities.map(u => <option key={u._id || u.id} value={u._id || u.id}>{u.university_name}</option>)}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-[10px] font-black uppercase text-slate-400 mb-1 block">Doc Type</label>
                                            <select value={uploadCascade.type}
                                                onChange={e => setUploadCascade(p => ({ ...p, type: e.target.value }))}
                                                disabled={!uploadCascade.universityId}
                                                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                                                <option value="">Select Type</option>
                                                {types.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}
                                            </select>
                                        </div>
                                    </div>

                                    {uploadCascade.universityId && uploadCascade.type && (
                                        <div className="space-y-3 pt-3 border-t border-slate-100">
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                <div>
                                                    <label className="text-[10px] font-black uppercase text-slate-400 mb-1 block">Title</label>
                                                    <input type="text" placeholder="Document title..." value={uploadFields.title}
                                                        onChange={e => setUploadFields(p => ({ ...p, title: e.target.value }))}
                                                        className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm" />
                                                </div>
                                                <div>
                                                    <label className="text-[10px] font-black uppercase text-slate-400 mb-1 block">File</label>
                                                    <input id="main-file-upload" type="file" onChange={e => setUploadFields(p => ({ ...p, file: e.target.files[0] }))}
                                                        className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm" />
                                                </div>
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-black uppercase text-slate-400 mb-1 block">URL (Optional)</label>
                                                <input type="url" placeholder="https://..." value={uploadFields.url}
                                                    onChange={e => setUploadFields(p => ({ ...p, url: e.target.value }))}
                                                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm" />
                                            </div>
                                            <div className="flex justify-end">
                                                <button type="submit" disabled={uploading} className="px-6 py-2.5 bg-indigo-600 text-white rounded-lg font-bold text-sm hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-2">
                                                    {uploading ? <FiRefreshCw className="animate-spin" /> : <FiCheckCircle />}
                                                    {uploading ? "Uploading..." : "Publish Leaflet"}
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </form>

                                {/* Recent Uploads Table */}
                                <div className="mt-8 pt-6 border-t border-slate-100">
                                    <p className="text-sm font-black text-slate-700 mb-4 flex items-center gap-2">
                                        Recent Uploads
                                        <span className="px-2 py-0.5 bg-indigo-50 text-indigo-600 text-[10px] font-bold rounded-full">{filteredRecentDocs.length}</span>
                                    </p>

                                    <div className="overflow-x-auto rounded-lg border border-slate-100">
                                        <table className="w-full text-sm text-left">
                                            <thead>
                                                <tr className="bg-slate-50 border-b border-slate-100">
                                                    {["#", "Title", "Country", "University", "Type", "File", "Actions"].map(h => (
                                                        <th key={h} className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-400">{h}</th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-50">
                                                {filteredRecentDocs.map((doc, i) => {
                                                    const fileUrl = doc.fileUrl?.startsWith('http')
                                                        ? doc.fileUrl
                                                        : `${import.meta.env.VITE_API_URL?.replace("/api", "")}/uploads${doc.fileUrl}`;
                                                    return (
                                                        <tr key={doc._id} className="hover:bg-slate-50/60 transition-colors">
                                                            <td className="px-4 py-4 text-slate-400 font-bold text-xs">{i + 1}</td>
                                                            <td className="px-4 py-4 text-slate-700 font-bold max-w-[150px] truncate">{doc.title}</td>
                                                            <td className="px-4 py-4 text-slate-600 text-xs">{doc.university_program_id?.country || doc._upCountry || "—"}</td>
                                                            <td className="px-4 py-4 text-slate-600 text-xs truncate max-w-[150px]">{doc.university_program_id?.name || doc._upName || "—"}</td>
                                                            <td className="px-4 py-4">
                                                                <span className="px-2 py-0.5 bg-purple-50 text-purple-600 rounded-md text-[10px] font-bold border border-purple-100 uppercase tracking-widest">{doc.document_type || "—"}</span>
                                                            </td>
                                                            <td className="px-4 py-4">
                                                                <div className="flex gap-2">
                                                                    <a href={fileUrl} target="_blank" rel="noreferrer" className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-600 hover:text-white transition-all shadow-sm"><FiEye size={12} /></a>
                                                                    <button onClick={() => { navigator.clipboard.writeText(fileUrl); toast.success("URL Copied"); }} className="p-1.5 bg-slate-50 text-slate-400 rounded-lg hover:bg-indigo-50 hover:text-indigo-600 transition-all border border-slate-100"><FiCopy size={12} /></button>
                                                                </div>
                                                            </td>
                                                            <td className="px-4 py-4">
                                                                {isAdmin && (
                                                                    <div className="flex gap-1">
                                                                        <button onClick={() => setEditItem({ type: "doc", id: doc._id, name: doc.title, data: doc })} className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"><FiEdit size={13} /></button>
                                                                        <button onClick={() => setDeleteItem({ type: "doc", id: doc._id, label: doc.title })} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"><FiTrash2 size={13} /></button>
                                                                    </div>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                                {filteredRecentDocs.length === 0 && (
                                                    <tr><td colSpan="7" className="px-4 py-8 text-center text-slate-400 italic">No recent documents found</td></tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </FormSection>
                        )}
                    </div>
                </div>
            )}

            {activeTab === "viewall" && (
                <div className="space-y-6 pb-20">
                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="relative">
                            <FiGlobe className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                            <input type="text" placeholder="Filter by Country..." value={countryFilter}
                                onChange={e => setCountryFilter(e.target.value)}
                                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm font-bold text-slate-700" />
                        </div>
                        <div className="relative">
                            <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                            <input type="text" placeholder="Search University Name..." value={universityFilter}
                                onChange={e => setUniversityFilter(e.target.value)}
                                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm font-bold text-slate-700" />
                        </div>
                    </div>

                    <div className="flex flex-col gap-6">
                        {Object.keys(universitiesByCountry)
                            .filter(countryName => countryName.toLowerCase().includes(countryFilter.toLowerCase()))
                            .map((countryName) => {
                                const filteredUnis = Object.keys(universitiesByCountry[countryName])
                                    .filter(uniName => uniName.toLowerCase().includes(universityFilter.toLowerCase()))
                                    .reduce((acc, uniName) => {
                                        acc[uniName] = universitiesByCountry[countryName][uniName];
                                        return acc;
                                    }, {});

                                if (universityFilter && Object.keys(filteredUnis).length === 0) return null;

                                return (
                                    <div key={countryName} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                                        {/* Country Header */}
                                        <div className="px-5 py-4 bg-slate-50/50 border-b border-slate-100 flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 bg-indigo-600 text-white rounded-xl shadow-lg flex items-center justify-center shrink-0">
                                                    <FiGlobe size={16} />
                                                </div>
                                                <div>
                                                    <span className="font-bold text-slate-800 text-base tracking-tight block">{countryName}</span>
                                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Region</p>
                                                </div>
                                            </div>
                                            <span className="px-3 py-1 bg-indigo-50 border border-indigo-100 rounded-full text-[10px] font-black text-indigo-700 uppercase tracking-wider">{Object.keys(filteredUnis).length} Institutions</span>
                                        </div>

                                        {/* Universities List */}
                                        <div className="divide-y divide-slate-100">
                                            {Object.entries(filteredUnis).length === 0 ? (
                                                <div className="px-6 py-10 text-center">
                                                    <p className="text-slate-400 text-xs font-bold uppercase tracking-[0.2em] italic">No Matching Institutions</p>
                                                </div>
                                            ) : (
                                                Object.entries(filteredUnis).map(([uniName, uniData]) => {
                                                    const uniDocs = uniData.docs;
                                                    const uniId = uniData.id;
                                                    return (
                                                        <div key={uniName} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between hover:bg-slate-50 transition-all group gap-4">
                                                            <div className="flex items-center gap-4 flex-1 min-w-0">
                                                                <div className="min-w-0 flex-1">
                                                                    <p className="font-bold text-slate-700 truncate text-sm sm:text-base group-hover:text-indigo-600 transition-colors leading-snug">{uniName}</p>
                                                                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                                                                        <div className="flex items-center gap-1.5 px-2 py-0.5 bg-indigo-50 rounded border border-indigo-100">
                                                                            <FiFileText size={10} className="text-indigo-500" />
                                                                            <span className="text-[9px] font-bold uppercase tracking-widest text-indigo-600">{uniDocs.length} Assets</span>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <div className="flex items-center gap-2">
                                                                {uniId && (
                                                                    <button
                                                                        onClick={() => navigate(`/leaflets/university/${uniId}`)}
                                                                        className="p-2 bg-white text-indigo-600 rounded-lg hover:bg-indigo-600 hover:text-white transition-all border border-slate-200 hover:border-indigo-600 shadow-sm flex items-center gap-2"
                                                                        title="Open Details"
                                                                    >
                                                                        <FiEye size={14} />
                                                                        <span className="text-[9px] font-bold uppercase tracking-widest hidden lg:inline">Explore</span>
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                    </div>
                </div>
            )}

            {deleteItem && (
                <AlertDialog open={!!deleteItem} onOpenChange={() => setDeleteItem(null)}>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                            <AlertDialogDescription>This will permanently delete the {deleteItem.type} "<strong>{deleteItem.label}</strong>".</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={confirmDelete} className="bg-red-600 hover:bg-red-700">Delete</AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            )}

            {editItem && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
                        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-indigo-50/50">
                            <h3 className="font-black text-slate-800 flex items-center gap-2"><FiEdit /> Edit {editItem.type}</h3>
                            <button onClick={() => setEditItem(null)} className="p-1.5 text-slate-400 hover:bg-white rounded-lg"><FiX /></button>
                        </div>
                        <div className="p-6">
                            <label className="text-[10px] font-black uppercase text-slate-400 mb-1 block">New {editItem.type === 'doc' ? 'Title' : 'Name'}</label>
                            <input
                                type="text"
                                value={editItem.type === 'doc' ? editForm.title : editForm.name}
                                onChange={(e) => editItem.type === 'doc' ? setEditForm({ ...editForm, title: e.target.value }) : setEditForm({ ...editForm, name: e.target.value })}
                                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-sm font-bold focus:ring-4 focus:ring-indigo-500/10"
                            />
                            <div className="mt-6 flex justify-end gap-3">
                                <button onClick={() => setEditItem(null)} className="px-5 py-2.5 text-slate-500 font-bold text-sm">Cancel</button>
                                <button onClick={confirmUpdate} className="px-6 py-2.5 bg-indigo-600 text-white rounded-lg font-bold text-sm">Save Changes</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

const StatCard = ({ label, value, icon, color }) => (
    <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm transition-all hover:shadow-md hover:-translate-y-1">
        <div className="flex items-center gap-4">
            <div className={`p-3 rounded-xl border bg-${color}-50 text-${color}-600 border-${color}-100`}>{icon}</div>
            <div>
                <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-0.5">{label}</p>
                <p className="text-xl font-black text-slate-900 leading-tight">{value}</p>
            </div>
        </div>
    </div>
);

const FormSection = ({ title, icon, children }) => (
    <div>
        <div className="flex items-center gap-2 mb-6">
            <span className="p-2 bg-slate-50 text-slate-400 rounded-lg">{icon}</span>
            <h2 className="text-lg font-black text-slate-800">{title}</h2>
        </div>
        {children}
    </div>
);

export default LeafLetType;
