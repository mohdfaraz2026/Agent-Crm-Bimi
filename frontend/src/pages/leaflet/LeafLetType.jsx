import React, { useState, useEffect, useMemo } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useLocation } from "react-router-dom";
import { leafletService } from "../../services/leafletService";
import { brochureService } from "../../services/brochureService";
import {
    FiGlobe, FiLayers, FiPlus, FiUploadCloud,
    FiCheckCircle, FiChevronRight, FiX,
    FiTrash2, FiEdit, FiEye, FiFile, FiUsers,
    FiRefreshCw, FiAlignLeft, FiDownload, FiCopy,
    FiSearch, FiFileText, FiChevronDown, FiDatabase,
    FiActivity, FiInbox, FiUserPlus, FiExternalLink, FiGrid, FiList, FiTag, FiFolder, FiRotateCcw
} from "react-icons/fi";
import PageHeader from "../../components/layout/PageHeader";
import { useToast } from "../../components/ui/toast";
import { getFullUrl } from "../../utils/helpers";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../../components/ui/alert-dialog";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "../../components/ui/dialog";

const SIDEBAR_ITEMS = [
    { id: "type", label: "Document Type", icon: <FiLayers />, color: "purple" },
    { id: "upload", label: "Upload Doc", icon: <FiUploadCloud />, color: "amber" },
];
const MAX_VIDEO_FILE_SIZE = 100 * 1024 * 1024;

const copyText = async (text) => {
    if (!text) return false;

    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        // Ignore and fallback to textarea method.
    }

    try {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        textarea.setSelectionRange(0, text.length);
        const copied = document.execCommand("copy");
        document.body.removeChild(textarea);
        return copied;
    } catch {
        return false;
    }
};

const LeafLetType = () => {
    const toast = useToast();
    const navigate = useNavigate();
    const location = useLocation();
    const { user } = useSelector((s) => s.auth);
    const isTrashView = location.pathname.includes("/leaflets/trash");
    const isAdmin = user?.role === "SUPER_ADMIN" || user?.role === "ADMIN";
    const canManageTrash = user?.role === "SUPER_ADMIN";

    // -- Tab & Sidebar state --
    const [activeTab, setActiveTab] = useState("forms"); // forms | viewall
    const [activeSidebar, setActiveSidebar] = useState("type");

    // -- Data --
    const [_stats, setStats] = useState({});
    const [types, setTypes] = useState([]);
    const [allDocs, setAllDocs] = useState([]);
    const [loadingInit, setLoadingInit] = useState(true);

    // -- Cascading Dropdown States (Upload Form) --
    const [cpCountries, setCpCountries] = useState([]);
    const [cpUniversities, setCpUniversities] = useState([]);
    const [loadingCpCountries, setLoadingCpCountries] = useState(false);
    const [loadingUnis, setLoadingUnis] = useState(false);
    const [uploadCascade, setUploadCascade] = useState({ country: "", universityId: "", universityName: "", type: "" });
    const [uploadFields, setUploadFields] = useState({ title: "", files: [], source: "", url: "" });
    const [uploading, setUploading] = useState(false);
    const [fileSelectionConfirm, setFileSelectionConfirm] = useState(null); // { files, source }
    const [isFileSelectionConfirmed, setIsFileSelectionConfirmed] = useState(true);
    const [uploadSourcePickerOpen, setUploadSourcePickerOpen] = useState(false);

    // -- View All Filters --
    const [countryFilter, setCountryFilter] = useState("");
    const [universityFilter, setUniversityFilter] = useState("");

    // -- Edit / Delete --
    const [deleteItem, setDeleteItem] = useState(null); // {type, id, label}
    const [editItem, setEditItem] = useState(null); // { type, id, name, data }
    const [editForm, setEditForm] = useState({ name: "", title: "", file: null, url: "" });
    const editFileRef = React.useRef(null);

    const validateSelectedFile = (file) => {
        if (!file) return true;
        if (file.type?.startsWith("video/") && file.size > MAX_VIDEO_FILE_SIZE) {
            toast.error("Video size 100MB se zyada nahi hona chahiye.");
            return false;
        }
        return true;
    };

    const applyMainFilesSelection = (files, source = "files") => {
        setUploadFields((prev) => ({ ...prev, files, source }));
        setIsFileSelectionConfirmed(true);
    };

    const resetMainUploadInputs = () => {
        const fileInput = document.getElementById("main-file-upload");
        const folderInput = document.getElementById("main-folder-upload");
        if (fileInput) fileInput.value = "";
        if (folderInput) folderInput.value = "";
    };

    const handleCancelFileSelectionConfirm = () => {
        const targetInputId = fileSelectionConfirm?.source === "folder" ? "main-folder-upload" : "main-file-upload";
        const targetInput = document.getElementById(targetInputId);
        if (targetInput) targetInput.value = "";
        setIsFileSelectionConfirmed(true);
        setFileSelectionConfirm(null);
    };

    const handleMainFilesSelection = (fileList, source = "files") => {
        const files = Array.from(fileList || []);
        if (!files.length) {
            setUploadFields((prev) => ({ ...prev, files: [], source: "" }));
            return;
        }

        const invalidFile = files.find((file) => !validateSelectedFile(file));
        if (invalidFile) return;

        const shouldConfirmSelection = source === "folder" || files.length > 1;
        if (shouldConfirmSelection) {
            setIsFileSelectionConfirmed(false);
            setFileSelectionConfirm({ files, source });
            return;
        }

        applyMainFilesSelection(files, source);
    };

    const openMainFilePicker = () => {
        setUploadSourcePickerOpen(false);
        const fileInput = document.getElementById("main-file-upload");
        if (!fileInput) return;
        fileInput.value = "";
        fileInput.click();
    };

    const collectFilesFromDirectoryHandle = async (directoryHandle) => {
        const files = [];

        const walkDirectory = async (handle, prefix = "") => {
            for await (const entry of handle.values()) {
                if (entry.kind === "file") {
                    const file = await entry.getFile();
                    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
                    try {
                        Object.defineProperty(file, "webkitRelativePath", { value: relativePath });
                    } catch {
                        // Ignore if browser blocks redefining file properties.
                    }
                    files.push(file);
                    continue;
                }

                if (entry.kind === "directory") {
                    const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
                    await walkDirectory(entry, nextPrefix);
                }
            }
        };

        await walkDirectory(directoryHandle);
        return files;
    };

    const openMainFolderPicker = async () => {
        setUploadSourcePickerOpen(false);

        const hasDirectoryPicker = typeof window !== "undefined" && typeof window.showDirectoryPicker === "function";
        if (hasDirectoryPicker) {
            try {
                const directoryHandle = await window.showDirectoryPicker();
                const files = await collectFilesFromDirectoryHandle(directoryHandle);

                if (!files.length) {
                    toast.error("Selected folder is empty.");
                    return;
                }

                handleMainFilesSelection(files, "folder");
                return;
            } catch (error) {
                if (error?.name === "AbortError") return;
                // Fallback to hidden folder input.
            }
        }

        const folderInput = document.getElementById("main-folder-upload");
        if (!folderInput) return;
        folderInput.value = "";
        folderInput.click();
    };

    // Sync editForm when editItem changes
    useEffect(() => {
        if (editItem) {
            setEditForm({
                name: editItem.name || "",
                title: editItem.data?.title || "",
                file: null,
            });
            if (editFileRef.current) editFileRef.current.value = "";
        }
    }, [editItem]);

    useEffect(() => { fetchAll(); }, [isTrashView]);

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

    // Match brochure flow: prefix custom university so backend resolves to UniversityProgram.
    const selectedUpId = useMemo(() => {
        if (!uploadCascade.universityId || !uploadCascade.type) return null;
        return `custom_uni_${uploadCascade.universityId}`;
    }, [uploadCascade]);

    const fetchAll = async () => {
        try {
            const [statsRes, typesRes, docsRes] = await Promise.all([
                leafletService.getStats(),
                leafletService.getLeafletTypes({ onlyDeleted: isTrashView }),
                leafletService.getAllLeaflets({ onlyDeleted: isTrashView }),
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

    const handleUpload = async (e) => {
        e.preventDefault();
        if (!(uploadFields.files?.length > 0) && !uploadFields.url.trim()) {
            toast.error("Please attach a file or enter a URL");
            return;
        }

        if ((uploadFields.files?.length > 0) && !isFileSelectionConfirmed) {
            setFileSelectionConfirm({
                files: uploadFields.files,
                source: uploadFields.source || "files",
            });
            return;
        }

        const upId = selectedUpId;
        if (!upId) {
            toast.error("Please select a university and type");
            return;
        }

        setUploading(true);
        try {
            const typeObj = types.find(t => (t._id || t.id) === uploadCascade.type);
            const uploadRequests = [];

            if (uploadFields.files?.length > 0) {
                uploadFields.files.forEach((file) => {
                    const fd = new FormData();
                    fd.append("title", uploadFields.title?.trim() || file?.name || "Document");
                    fd.append("file", file);
                    if (typeObj) {
                        fd.append("document_type", typeObj.name);
                        fd.append("leaflet_type_id", typeObj._id || typeObj.id);
                    }
                    fd.append("upName", uploadCascade.universityName);
                    fd.append("upCountry", uploadCascade.country);
                    uploadRequests.push(leafletService.createLeaflet(upId, fd));
                });
            } else {
                const fd = new FormData();
                fd.append("title", uploadFields.title?.trim() || "Document");
                fd.append("url", uploadFields.url.trim());
                if (typeObj) {
                    fd.append("document_type", typeObj.name);
                    fd.append("leaflet_type_id", typeObj._id || typeObj.id);
                }
                fd.append("upName", uploadCascade.universityName);
                fd.append("upCountry", uploadCascade.country);
                uploadRequests.push(leafletService.createLeaflet(upId, fd));
            }

            await Promise.all(uploadRequests);
            const uploadedCount = uploadFields.files?.length || 1;
            toast.success(uploadedCount > 1 ? `${uploadedCount} documents uploaded` : "Document uploaded");
            setUploadFields({ title: "", files: [], source: "", url: "" });
            setUploadCascade({ country: "", universityId: "", universityName: "", type: "" });
            setIsFileSelectionConfirmed(true);
            resetMainUploadInputs();
            await fetchAll();
        } catch (err) { toast.error(err?.response?.data?.message || "Upload failed"); }
        finally { setUploading(false); }
    };

    const confirmUpdate = async (e) => {
        if (e) e.preventDefault();
        if (!editItem) return;
        try {
            if (editItem.type === 'type') {
                await leafletService.updateLeafletType(editItem.id, { name: editForm.name });
            } else if (editItem.type === 'doc') {
                const fd = new FormData();
                fd.append('title', editForm.title);
                if (editForm.file) fd.append('file', editForm.file);
                await leafletService.updateLeaflet(editItem.id, fd);
            }
            toast.success('Updated successfully');
            setEditItem(null);
            await fetchAll();
        } catch (err) { toast.error(err?.response?.data?.message || 'Update failed'); }
    };

    const confirmDelete = async () => {
        if (!deleteItem) return;
        try {
            if (isTrashView) {
                if (!canManageTrash) {
                    toast.error("Only super admin can manage trash.");
                    return;
                }
                if (deleteItem.action === "restore") {
                    if (deleteItem.type === "type") await leafletService.restoreLeafletType(deleteItem.id);
                    else if (deleteItem.type === "doc") await leafletService.restoreLeaflet(deleteItem.id);
                    toast.success("Restored successfully");
                } else {
                    if (deleteItem.type === "type") await leafletService.permanentlyDeleteLeafletType(deleteItem.id);
                    else if (deleteItem.type === "doc") await leafletService.permanentlyDeleteLeaflet(deleteItem.id);
                    toast.success("Permanently deleted");
                }
            } else {
                if (deleteItem.type === "type") await leafletService.deleteLeafletType(deleteItem.id);
                else if (deleteItem.type === "doc") await leafletService.deleteLeaflet(deleteItem.id);
                toast.success("Deleted successfully");
            }
            await fetchAll();
        } catch (err) { toast.error(err?.response?.data?.message || "Delete failed"); }
        finally { setDeleteItem(null); }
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
            <PageHeader
                breadcrumbs={[
                    { label: "Dashboard", link: "/dashboard" },
                    { label: "Leaflet Management", link: "/leaflets" },
                    ...(isTrashView ? [{ label: "Trash" }] : []),
                ]}
            />

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-black text-slate-900">{isTrashView ? "Leaflet Trash" : "Leaflet Management"}</h1>
                    <p className="text-slate-400 text-sm">
                        {isTrashView ? "Restore or permanently delete removed leaflet records." : "Organize and Store Marketing Materials"}
                    </p>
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

            {/* -- 3 Tabs -- */}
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
                            {SIDEBAR_ITEMS.map((item) => {
                                const colorMap = {
                                    blue: "bg-indigo-50 text-indigo-600",
                                    indigo: "bg-indigo-50 text-indigo-600",
                                    purple: "bg-purple-50 text-purple-600",
                                    cyan: "bg-cyan-50 text-cyan-600",
                                    emerald: "bg-emerald-50 text-emerald-600",
                                    amber: "bg-amber-50 text-amber-600",
                                };
                                const active = activeSidebar === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        onClick={() => setActiveSidebar(item.id)}
                                        className={`lg:w-full flex items-center gap-3 px-4 py-3.5 text-sm font-semibold transition-all border-b-2 lg:border-b-0 lg:border-l-4 whitespace-nowrap ${active
                                            ? "border-indigo-600 bg-indigo-50 text-indigo-700 font-bold"
                                            : "border-transparent text-slate-600 hover:bg-slate-50"
                                            }`}
                                    >
                                        <span className={`p-1.5 rounded-lg ${colorMap[item.color]}`}>{item.icon}</span>
                                        <span className="lg:block text-base">{item.label}</span>
                                    </button>
                                );
                            })}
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
                                <DataTable
                                    columns={["#", "Type Name", "Actions"]}
                                    rows={types.map((t, i) => [
                                        i + 1, t.name,
                                        <div key="act" className="flex items-center gap-2">
                                            {!isTrashView && (
                                                <button onClick={() => setEditItem({ type: "type", id: t._id || t.id, name: t.name })} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"><FiEdit size={16} /></button>
                                            )}
                                            <button
                                                onClick={() => setDeleteItem({ type: "type", id: t._id || t.id, label: t.name, action: isTrashView ? "restore" : "delete" })}
                                                className={`p-2 rounded-lg transition-all ${isTrashView ? "text-slate-400 hover:text-emerald-600 hover:bg-emerald-50" : "text-slate-400 hover:text-red-600 hover:bg-red-50"}`}
                                                title={isTrashView ? "Restore" : "Delete"}
                                            >
                                                {isTrashView ? <FiRotateCcw size={16} /> : <FiTrash2 size={16} />}
                                            </button>
                                            {isTrashView && (
                                                <button
                                                    onClick={() => setDeleteItem({ type: "type", id: t._id || t.id, label: t.name, action: "permanent" })}
                                                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                                    title="Delete Permanently"
                                                >
                                                    <FiTrash2 size={16} />
                                                </button>
                                            )}
                                        </div>
                                    ])}
                                />
                            </FormSection>
                        )}

                        {activeSidebar === "upload" && (
                            <FormSection title="Upload Document" icon={<FiUploadCloud />}>
                                <form onSubmit={handleUpload} className="space-y-5">
                                    {/* Cascade Row */}
                                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                                        <div>
                                            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1 mb-1 block">Country {loadingCpCountries && <FiRefreshCw className="inline animate-spin ml-1 text-slate-400" size={10} />}</label>
                                            <select value={uploadCascade.country}
                                                onChange={e => setUploadCascade({ country: e.target.value, universityId: "", universityName: "", type: "" })}
                                                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 appearance-none">
                                                <option value="">Select Country</option>
                                                {cpCountries.map(c => <option key={c} value={c}>{c}</option>)}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1 mb-1 block">University {loadingUnis && <FiRefreshCw className="inline animate-spin ml-1 text-slate-400" size={10} />}</label>
                                            <select value={uploadCascade.universityId}
                                                onChange={e => {
                                                    const uni = cpUniversities.find(u => (u._id || u.id) === e.target.value);
                                                    setUploadCascade(p => ({ ...p, universityId: e.target.value, universityName: uni?.university_name || "" }));
                                                }}
                                                disabled={!uploadCascade.country || loadingUnis}
                                                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 appearance-none disabled:opacity-50">
                                                <option value="">Select University</option>
                                                {cpUniversities.map(u => <option key={u._id || u.id} value={u._id || u.id}>{u.university_name}</option>)}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1 mb-1 block">Doc Type</label>
                                            <select value={uploadCascade.type}
                                                onChange={e => setUploadCascade(p => ({ ...p, type: e.target.value }))}
                                                disabled={!uploadCascade.universityId}
                                                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 appearance-none disabled:opacity-50">
                                                <option value="">Select Type</option>
                                                {types.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}
                                            </select>
                                        </div>
                                    </div>

                                    {/* Path display */}
                                    {uploadCascade.country && (
                                        <div className="flex items-center gap-2 flex-wrap p-3 bg-slate-50 rounded-lg">
                                            {[uploadCascade.country, uploadCascade.universityName,
                                            types.find(t => (t._id || t.id) === uploadCascade.type)?.name,
                                            ].filter(Boolean).map((p, i, arr) => (
                                                <React.Fragment key={i}>
                                                    <span className="px-3 py-1 bg-indigo-50 border border-blue-100 text-indigo-700 rounded-lg text-xs font-bold">{p}</span>
                                                    {i < arr.length - 1 && <FiChevronRight className="text-slate-300" size={12} />}
                                                </React.Fragment>
                                            ))}
                                        </div>
                                    )}

                                    {/* Upload fields */}
                                    {uploadCascade.universityId && uploadCascade.type && (
                                        <div className="space-y-4 pt-3 border-t border-slate-100">
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <div>
                                                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1 mb-1 block">Title</label>
                                                    <input type="text" placeholder="Document title..." value={uploadFields.title}
                                                        onChange={e => setUploadFields(p => ({ ...p, title: e.target.value }))}
                                                        className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:bg-white transition-all" />
                                                </div>
                                                <div>
                                                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1 mb-1 block">Physical File Asset <span className="text-slate-400 text-[10px] font-normal">(select files or whole folder, video max 100MB)</span></label>
                                                    <div className={`p-3 rounded-lg border transition-all ${uploadFields.files?.length ? "bg-indigo-50 border-blue-300" : "bg-slate-50 border-slate-200"}`}>
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => setUploadSourcePickerOpen(true)}
                                                                className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
                                                            >
                                                                <FiUploadCloud size={13} />
                                                                Select Files / Folder
                                                            </button>
                                                            <input
                                                                id="main-file-upload"
                                                                type="file"
                                                                multiple
                                                                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.rtf,image/*,video/*"
                                                                onChange={(e) => handleMainFilesSelection(e.target.files, "files")}
                                                                className="hidden"
                                                            />
                                                            <input
                                                                id="main-folder-upload"
                                                                type="file"
                                                                multiple
                                                                webkitdirectory="true"
                                                                directory="true"
                                                                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.rtf,image/*,video/*"
                                                                onChange={(e) => handleMainFilesSelection(e.target.files, "folder")}
                                                                className="hidden"
                                                            />
                                                        </div>

                                                        <div className={`mt-3 flex items-start gap-2 text-sm font-medium ${uploadFields.files?.length ? "text-indigo-700" : "text-slate-400"}`}>
                                                            <FiFile size={14} className="mt-0.5 shrink-0" />
                                                            {uploadFields.files?.length ? (
                                                                <div className="min-w-0">
                                                                    <div className="font-bold">
                                                                        {uploadFields.files.length} file(s) selected{uploadFields.source ? ` from ${uploadFields.source}` : ""}.
                                                                    </div>
                                                                    <div className="text-xs text-indigo-500 mt-1 truncate">
                                                                        {uploadFields.files.slice(0, 3).map((f) => f.name).join(", ")}
                                                                        {uploadFields.files.length > 3 ? ` +${uploadFields.files.length - 3} more` : ""}
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <span>Select files or select a folder...</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1 mb-1 block">External Document URL <span className="text-slate-400 text-[10px] font-normal">(optional)</span></label>
                                                <input
                                                    type="url"
                                                    placeholder="https://example.com/document.pdf"
                                                    value={uploadFields.url}
                                                    onChange={e => setUploadFields(p => ({ ...p, url: e.target.value }))}
                                                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:bg-white transition-all"
                                                />
                                            </div>
                                            {!(uploadFields.files?.length > 0) && !uploadFields.url.trim() && (
                                                <p className="text-xs text-amber-500 font-bold italic">⚠ Please attach a file or enter URL.</p>
                                            )}
                                            <div className="flex justify-end pt-2">
                                                <button type="submit" disabled={uploading || (!(uploadFields.files?.length > 0) && !uploadFields.url.trim())} className="px-10 py-2.5 bg-indigo-600 text-white rounded-lg font-black text-xs uppercase tracking-widest hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-2 shadow-lg shadow-indigo-100 active:scale-95 transition-all">
                                                    {uploading ? <FiRefreshCw className="animate-spin" size={14} /> : <FiUploadCloud size={14} />}
                                                    {uploading ? "Uploading..." : "Publish Leaflet"}
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </form>

                                {/* Recent Uploads Table */}
                                <div className="mt-8 pt-6 border-t border-slate-100">
                                    <div className="flex items-center justify-between mb-4">
                                        <p className="text-sm font-black text-slate-700 flex items-center gap-2 uppercase tracking-wide">
                                            Recent Activity
                                            <CountBadge count={filteredRecentDocs.length} />
                                        </p>
                                    </div>

                                    <DataTable
                                        columns={["#", "Title", "Country", "University", "Type", "Asset", "Actions"]}
                                        rows={filteredRecentDocs.map((doc, i) => {
                                            const localFile = doc.fileUrl ? getFullUrl(doc.fileUrl) : null;
                                            const externalUrl = (doc.url && doc.url.startsWith("http")) ? doc.url : null;
                                            const fileUrl = localFile || externalUrl;

                                            return [
                                                <span key="index" className="text-slate-400 font-bold">{i + 1}</span>,
                                                <span key="title" className="text-slate-800 font-bold">{doc.title}</span>,
                                                <span key="country" className="text-slate-500 font-semibold">{doc.university_program_id?.country || doc._upCountry || "—"}</span>,
                                                <span key="uni" className="text-slate-600 font-bold truncate max-w-[150px] inline-block">{doc.university_program_id?.name || doc._upName || "—"}</span>,
                                                <span key="type" className="px-2 py-0.5 bg-purple-50 text-purple-600 rounded-md text-[10px] font-bold border border-purple-100 uppercase tracking-widest">{doc.document_type || "—"}</span>,
                                                <div key="asset" className="flex items-center gap-2">
                                                    {fileUrl ? (
                                                        <>
                                                            <a href={fileUrl} target="_blank" rel="noreferrer" className="p-2 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-600 hover:text-white transition-all shadow-sm" title="View"><FiEye size={14} /></a>
                                                            <button onClick={async () => {
                                                                const copied = await copyText(fileUrl);
                                                                if (copied) toast.success("URL Copied");
                                                                else toast.error("Copy failed");
                                                            }} className="p-2 bg-slate-50 text-slate-400 rounded-lg hover:bg-indigo-50 hover:text-indigo-600 transition-all border border-slate-100 shadow-sm" title="Copy Link"><FiCopy size={14} /></button>
                                                        </>
                                                    ) : <span className="text-slate-300 text-[10px] italic">No asset</span>}
                                                </div>,
                                                <div key="act" className="flex items-center gap-2">
                                                    {isAdmin && (
                                                        <>
                                                            {!isTrashView && (
                                                                <button onClick={() => setEditItem({ type: "doc", id: doc._id, name: doc.title, data: doc })} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all" title="Edit"><FiEdit size={16} /></button>
                                                            )}
                                                            <button
                                                                onClick={() => setDeleteItem({ type: "doc", id: doc._id, label: doc.title || doc.name, action: isTrashView ? "restore" : "delete" })}
                                                                className={`p-2 rounded-lg transition-all ${isTrashView ? "text-slate-400 hover:text-emerald-600 hover:bg-emerald-50" : "text-slate-400 hover:text-red-600 hover:bg-red-50"}`}
                                                                title={isTrashView ? "Restore" : "Delete"}
                                                            >
                                                                {isTrashView ? <FiRotateCcw size={16} /> : <FiTrash2 size={16} />}
                                                            </button>
                                                            {isTrashView && (
                                                                <button
                                                                    onClick={() => setDeleteItem({ type: "doc", id: doc._id, label: doc.title || doc.name, action: "permanent" })}
                                                                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                                                    title="Delete Permanently"
                                                                >
                                                                    <FiTrash2 size={16} />
                                                                </button>
                                                            )}
                                                        </>
                                                    )}
                                                </div>
                                            ];
                                        })}
                                    />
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

            {/* -- Unified Modals -- */}

            {/* Edit Dialog */}
            <Dialog open={!!editItem} onOpenChange={(open) => !open && setEditItem(null)}>
                <DialogContent className="sm:max-w-[500px] p-0 overflow-hidden rounded-2xl border-none shadow-2xl">
                    <DialogHeader className="p-6 bg-slate-50 border-b border-slate-100">
                        <DialogTitle className="text-xl font-black text-slate-800 flex items-center gap-2">
                            <FiEdit className="text-indigo-600" />
                            Edit {editItem?.type === 'type' ? 'Document Type' : 'Document'}
                        </DialogTitle>
                        <DialogDescription className="text-slate-400 font-bold text-xs uppercase tracking-widest">
                            {editItem?.name || 'Loading details...'}
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={confirmUpdate} className="p-6 space-y-5">
                        {editItem?.type === 'type' ? (
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Type Name</label>
                                <input
                                    type="text"
                                    value={editForm.name}
                                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:bg-white transition-all"
                                    placeholder="Enter type name..."
                                    required
                                />
                            </div>
                        ) : (
                            <>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Document Title</label>
                                    <input
                                        type="text"
                                        value={editForm.title}
                                        onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:bg-white transition-all"
                                        placeholder="Enter title..."
                                        required
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Replace Physical File (Optional)</label>
                                    <div className="relative group">
                                        <input
                                            type="file"
                                            ref={editFileRef}
                                            onChange={(e) => setEditForm({ ...editForm, file: e.target.files[0] })}
                                            className="absolute inset-0 opacity-0 cursor-pointer z-10"
                                        />
                                        <div className={`flex items-center gap-3 px-4 py-3 bg-slate-50 border border-dashed rounded-xl transition-all ${editForm.file ? 'border-indigo-400 bg-indigo-50/50' : 'border-slate-200'}`}>
                                            <FiUploadCloud className={editForm.file ? 'text-indigo-600' : 'text-slate-400'} size={18} />
                                            <span className={`text-sm truncate font-bold ${editForm.file ? 'text-indigo-700' : 'text-slate-500'}`}>
                                                {editForm.file ? editForm.file.name : 'Choose new file...'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </>
                        )}

                        <DialogFooter className="pt-4 flex gap-3">
                            <button
                                type="button"
                                onClick={() => setEditItem(null)}
                                className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-slate-200 transition-all active:scale-95"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="flex-1 py-3 bg-indigo-600 text-white rounded-xl font-black text-xs uppercase tracking-widest hover:bg-indigo-700 shadow-lg shadow-indigo-100 transition-all active:scale-95"
                            >
                                Save Changes
                            </button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Upload Source Picker Dialog */}
            <Dialog open={uploadSourcePickerOpen} onOpenChange={setUploadSourcePickerOpen}>
                <DialogContent className="rounded-lg sm:max-w-[420px]">
                    <DialogHeader>
                        <DialogTitle className="text-xl font-bold text-slate-900">Select Upload Source</DialogTitle>
                        <DialogDescription>Choose whether you want to pick files directly or select a folder.</DialogDescription>
                    </DialogHeader>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
                        <button
                            type="button"
                            onClick={openMainFilePicker}
                            className="flex flex-col items-center justify-center gap-2 px-4 py-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition-all text-slate-700"
                        >
                            <FiFile size={18} />
                            <span className="text-sm font-bold">Select Files</span>
                        </button>
                        <button
                            type="button"
                            onClick={openMainFolderPicker}
                            className="flex flex-col items-center justify-center gap-2 px-4 py-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition-all text-slate-700"
                        >
                            <FiFolder size={18} />
                            <span className="text-sm font-bold">Select Folder</span>
                        </button>
                    </div>
                    <DialogFooter>
                        <button
                            type="button"
                            onClick={() => setUploadSourcePickerOpen(false)}
                            className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-bold hover:bg-slate-50 transition-all"
                        >
                            Cancel
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* File Selection Confirm Dialog */}
            <AlertDialog
                open={!!fileSelectionConfirm}
                onOpenChange={(open) => {
                    if (!open) handleCancelFileSelectionConfirm();
                }}
            >
                <AlertDialogContent className="rounded-lg max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-slate-900">Confirm File Selection</AlertDialogTitle>
                        <AlertDialogDescription className="pt-2">
                            {fileSelectionConfirm?.source === "folder"
                                ? `This folder contains ${fileSelectionConfirm?.files?.length || 0} file(s). Do you want to add them for upload?`
                                : `You selected ${fileSelectionConfirm?.files?.length || 0} files. Do you want to add them for upload?`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-4 gap-2">
                        <AlertDialogCancel
                            className="rounded-lg border-slate-200"
                            onClick={handleCancelFileSelectionConfirm}
                        >
                            Cancel
                        </AlertDialogCancel>
                        <button
                            onClick={() => {
                                if (fileSelectionConfirm?.files?.length) {
                                    applyMainFilesSelection(fileSelectionConfirm.files, fileSelectionConfirm.source);
                                }
                                setFileSelectionConfirm(null);
                            }}
                            className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-bold transition-all active:scale-95"
                        >
                            Yes, Add Files
                        </button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Delete Alert Dialog */}
            <AlertDialog open={!!deleteItem} onOpenChange={(open) => !open && setDeleteItem(null)}>
                <AlertDialogContent className="rounded-2xl border-none shadow-2xl p-0 overflow-hidden max-w-[400px]">
                    <div className="p-8 text-center bg-white">
                        <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6 shadow-sm border ${isTrashView && deleteItem?.action === "restore" ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-rose-50 text-rose-600 border-rose-100"}`}>
                            {isTrashView && deleteItem?.action === "restore" ? <FiRotateCcw size={32} /> : <FiTrash2 size={32} />}
                        </div>
                        <AlertDialogHeader>
                            <AlertDialogTitle className="text-xl font-black text-slate-800 text-center">
                                {isTrashView
                                    ? (deleteItem?.action === "restore" ? "Restore Item?" : "Permanently Delete Item?")
                                    : "Delete?"}
                            </AlertDialogTitle>
                            <AlertDialogDescription className="text-slate-500 font-medium text-center mt-2 px-4 leading-relaxed">
                                {isTrashView ? (
                                    deleteItem?.action === "restore"
                                        ? <>You are about to restore <span className="text-slate-900 font-bold italic underline decoration-emerald-200">"{deleteItem?.label}"</span>.</>
                                        : <>You are about to permanently delete <span className="text-slate-900 font-bold italic underline decoration-rose-200">"{deleteItem?.label}"</span>. This action cannot be undone.</>
                                ) : (
                                    <>You are about to move <span className="text-slate-900 font-bold italic underline decoration-rose-200">"{deleteItem?.label}"</span> .</>
                                )}
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <div className="flex flex-col sm:flex-row gap-3 mt-8">
                            <AlertDialogCancel className="border-none bg-slate-100 text-slate-600 rounded-xl font-black text-xs uppercase tracking-widest py-6 hover:bg-slate-200 transition-all flex-1 order-2 sm:order-1">
                                No, Keep it
                            </AlertDialogCancel>
                            <AlertDialogAction
                                onClick={confirmDelete}
                                className={`border-none text-white rounded-xl font-black text-xs uppercase tracking-widest py-6 transition-all flex-1 order-1 sm:order-2 active:scale-95 ${isTrashView && deleteItem?.action === "restore" ? "bg-emerald-600 hover:bg-emerald-700 shadow-lg shadow-emerald-100" : "bg-rose-600 hover:bg-rose-700 shadow-lg shadow-rose-100"}`}
                            >
                                {isTrashView
                                    ? (deleteItem?.action === "restore" ? "Yes, Restore" : "Yes, Delete Permanently")
                                    : "Yes, Delete"}
                            </AlertDialogAction>
                        </div>
                    </div>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

const StatCard = ({ label, value, icon, color }) => {
    const colors = {
        blue: "bg-indigo-50 text-indigo-600",
        indigo: "bg-indigo-50 text-indigo-600",
        purple: "bg-purple-50 text-purple-600",
        cyan: "bg-cyan-50 text-cyan-600",
        emerald: "bg-emerald-50 text-emerald-600",
        amber: "bg-amber-50 text-amber-600",
    };
    return (
        <div className="bg-white px-3 sm:px-4 py-2 sm:py-3 rounded-lg shadow-sm border border-slate-100 flex items-center gap-2 sm:gap-3">
            <div className={`p-2 rounded-lg ${colors[color] || colors.blue}`}>{icon}</div>
            <div>
                <p className="text-xl font-black text-slate-900 leading-none">{value ?? "—"}</p>
                <p className="text-xs font-bold text-slate-400 uppercase mt-1 tracking-widest">{label}</p>
            </div>
        </div>
    );
};

const FormSection = ({ title, icon, children }) => (
    <div>
        <div className="flex items-center gap-2 mb-5">
            <span className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">{icon}</span>
            <h2 className="text-lg font-black text-slate-800">{title}</h2>
        </div>
        {children}
    </div>
);

const CountBadge = ({ count }) => (
    <span className="px-2 py-0.5 bg-indigo-50 text-indigo-600 text-[10px] font-bold rounded-full border border-indigo-100 italic">
        {count}
    </span>
);

const StatusBadge = ({ status }) => {
    const isSuccess = status === "active" || status === "published";
    return (
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest border ${isSuccess ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-amber-50 text-amber-600 border-amber-100"
            }`}>
            {status}
        </span>
    );
};

const DataTable = ({ columns, rows }) => (
    <div className="w-full max-w-full overflow-x-auto rounded-lg border border-slate-100 shadow-sm no-scrollbar mt-4">
        <table className="w-full text-sm text-left min-w-max">
            <thead>
                <tr className="bg-slate-50 border-b border-slate-100 uppercase tracking-widest text-slate-400">
                    {columns.map((col, i) => (
                        <th key={i} className="px-4 py-3 text-[10px] font-black">{col}</th>
                    ))}
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
                {rows.length === 0 ? (
                    <tr>
                        <td colSpan={columns.length} className="px-4 py-8 text-center text-slate-400 italic font-medium">
                            No records found
                        </td>
                    </tr>
                ) : (
                    rows.map((row, i) => (
                        <tr key={i} className="hover:bg-slate-50/60 transition-colors">
                            {row.map((cell, j) => (
                                <td key={j} className="px-4 py-3 text-slate-600 font-medium">
                                    {cell}
                                </td>
                            ))}
                        </tr>
                    ))
                )}
            </tbody>
        </table>
    </div>
);

export default LeafLetType;
