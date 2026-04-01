import React, { useState, useEffect, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import { brochureService } from "../../services/brochureService";
import {
  FiGlobe, FiGrid, FiLayers, FiTag, FiPlus, FiUploadCloud,
  FiCheckCircle, FiChevronRight, FiChevronDown, FiX,
  FiTrash2, FiEdit, FiEye, FiFile, FiDatabase,
  FiRefreshCw, FiList, FiAlignLeft, FiCheck, FiDownload, FiCopy,
  FiFileText, FiImage, FiFolder, FiUsers, FiSearch,
  FiActivity, FiInbox, FiUserPlus, FiExternalLink, FiRotateCcw,
} from "react-icons/fi";
import PageHeader from "../../components/layout/PageHeader";
import { useToast } from "../../components/ui/toast";
import { getFullUrl } from "../../utils/helpers";
import AgentAssignmentModal from "./components/AgentAssignmentModal";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent,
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

const isDocLinkedToType = (doc, type) => {
  const typeId = type?._id || type?.id;
  const docTypeId = doc?.brochure_type_id?._id || doc?.brochure_type_id;
  const programTypeId = doc?.university_program_id?.brochure_type_id?._id || doc?.university_program_id?.brochure_type_id;

  return doc?.document_type === type?.name || docTypeId === typeId || programTypeId === typeId;
};

const copyText = async (text) => {
  if (!text) return false;

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to a temporary textarea when Clipboard API is unavailable or blocked.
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

// ─────────────────────────────────────────────────────────────────
const BrochureMasterManagement = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useSelector((s) => s.auth);
  const isTrashView = location.pathname.includes("/brochure/category-type/trash");
  const isAdmin = user?.role === "SUPER_ADMIN" || user?.role === "ADMIN";
  const canManageTrash = user?.role === "SUPER_ADMIN";
  const isHierarchyVisible = false; // Set to true to show Hierarchy tab
  const isViewAllAgentAssign = true; // Set to true to show agent assignment features in View All tab

  // ── Tab & Sidebar state ──
  const [activeTab, setActiveTab] = useState("forms"); // forms | viewall
  const [activeSidebar, setActiveSidebar] = useState("type");

  // ── Data ──
  const [stats, setStats] = useState({});
  const [types, setTypes] = useState([]);
  const [allDocs, setAllDocs] = useState([]); // All documents for View All tab

  // Hierarchy tab data — fetched from brochure DB (read-only, for tree display)
  const [countries, setCountries] = useState([]);
  const [universityPrograms, setUniversityPrograms] = useState([]);

  // ── Custom Programs — Countries & Universities ──
  const [cpCountries, setCpCountries] = useState([]);        // distinct country strings
  const [cpUniversities, setCpUniversities] = useState([]);  // CustomUniversity objects for selected country
  const [loadingCpCountries, setLoadingCpCountries] = useState(false);
  const [loadingUnis, setLoadingUnis] = useState(false);
  const [viewAllUniversityDetail, _setViewAllUniversityDetail] = useState(null);
  const [loadingInit, setLoadingInit] = useState(true);

  // ── Form states ──
  const [typeName, setTypeName] = useState("");
  const [uploadCascade, setUploadCascade] = useState({ country: "", universityId: "", universityName: "", type: "" });
  const [uploadFields, setUploadFields] = useState({ title: "", files: [], source: "", url: "" });
  const [uploading, setUploading] = useState(false);
  const [fileSelectionConfirm, setFileSelectionConfirm] = useState(null); // { files, source }
  const [isFileSelectionConfirmed, setIsFileSelectionConfirmed] = useState(true);
  const [uploadSourcePickerOpen, setUploadSourcePickerOpen] = useState(false);

  // ── Hierarchy expand state ──
  const [deleteItem, setDeleteItem] = useState(null); // {type, id, label}
  const [showStrongWarning, setShowStrongWarning] = useState(false);
  const [universityDocs, setUniversityDocs] = useState({});
  const [loadingDocs, setLoadingDocs] = useState({});

  // ── Hierarchy inline upload ──
  const [inlineUpload, setInlineUpload] = useState(null); // upId being uploaded
  const [inlineForm, setInlineForm] = useState({ title: "", file: null });

  // ── Recent Uploads ──
  const [loadingRecent, _setLoadingRecent] = useState(false);

  // ── Edit / Delete ──
  const [editItem, setEditItem] = useState(null); // { type, id, name, data }
  const [editForm, setEditForm] = useState({ name: '', title: '', file: null, url: '' });
  const editFileRef = React.useRef(null);

  // ── View All Filter ──
  const [countryFilter, setCountryFilter] = useState("");
  const [universityFilter, setUniversityFilter] = useState("");

  // ── Hierarchy tab state (still used by the Hierarchy tab) ──
  const [expandedCountry, setExpandedCountry] = useState(null);
  const [expandedUniversity, setExpandedUniversity] = useState(null);
  const [hierarchySearch, setHierarchySearch] = useState("");

  // ── Selection & Bulk Actions ──
  const [selectedUnis, setSelectedUnis] = useState([]);
  const [assignmentModalOpen, setAssignmentModalOpen] = useState(false);
  const [assignmentStats, setAssignmentStats] = useState([]);

  const validateSelectedFile = (file) => {
    if (!file) return true;
    if (file.type?.startsWith("video/") && file.size > MAX_VIDEO_FILE_SIZE) {
      toast.error("Video size 100MB se zyada nahi hona chahiye.");
      return false;
    }
    return true;
  };

  const applyMainFilesSelection = (files, source = "files") => {
    setUploadFields(p => ({ ...p, files, source }));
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
      setUploadFields(p => ({ ...p, files: [], source: "" }));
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
      // `values()` is async iterable over files/directories in File System Access API.
      for await (const entry of handle.values()) {
        if (entry.kind === "file") {
          const file = await entry.getFile();
          const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
          try {
            Object.defineProperty(file, "webkitRelativePath", { value: relativePath });
          } catch {
            // Ignore if browser prevents redefining properties on File object.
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
        // Fall through to hidden folder input fallback for unsupported/blocked cases.
      }
    }

    const folderInput = document.getElementById("main-folder-upload");
    if (!folderInput) return;
    folderInput.value = "";
    folderInput.click();
  };



  useEffect(() => {
    if (editItem) {
      setEditForm({
        name: editItem.name || '',
        title: editItem.data?.title || '',
        file: null,
        url: (editItem.data?.url && editItem.data.url.startsWith('http')) ? editItem.data.url : '',
      });
      if (editFileRef.current) editFileRef.current.value = '';
    }
  }, [editItem]);

  useEffect(() => {
    fetchAll();
  }, [isTrashView]);

  // Fetch distinct countries from Custom Programs on mount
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

  const filteredRecentDocs = useMemo(() => {
    let docs = [...allDocs];
    if (activeSidebar === "upload") {
      if (uploadCascade.country) {
        docs = docs.filter(d =>
          (d.university_program_id?.country || d._country) === uploadCascade.country
        );
      }
      if (uploadCascade.universityName) {
        docs = docs.filter(d =>
          (d.university_program_id?.name || d._upName) === uploadCascade.universityName
        );
      }
      if (uploadCascade.type) {
        const tn = types.find(t => (t._id || t.id) === uploadCascade.type)?.name;
        if (tn) docs = docs.filter(d => d.document_type === tn);
      }
    }
    return docs.slice(0, 20);
  }, [allDocs, uploadCascade, activeSidebar, types]);

  const fetchAll = async () => {
    try {
      const [statsRes, typesRes, docsRes, cntRes, upRes, assignStatsRes] = await Promise.all([
        brochureService.getStats(),
        brochureService.getBrochureTypes({ onlyDeleted: isTrashView }),
        brochureService.getAllBrochures({ onlyDeleted: isTrashView }),
        // Hierarchy tab data
        brochureService.getBrochureCountries(),
        brochureService.getAllUniversityPrograms(),
        // Assignment counts
        brochureService.getAssignmentCounts(),
      ]);
      setStats(statsRes?.data || {});
      setTypes(typesRes?.data || typesRes || []);
      setAllDocs(docsRes?.data || docsRes || []);
      setCountries(cntRes?.data || cntRes || []);
      setUniversityPrograms(upRes?.data || upRes || []);
      setAssignmentStats(assignStatsRes?.data || assignStatsRes || []);
    } catch (err) { toast.error(err?.response?.data?.message || "Failed to load data"); }
    finally { setLoadingInit(false); }
  };

  const confirmUpdate = async (e) => {
    if (e) e.preventDefault();
    if (!editItem) return;
    try {
      if (editItem.type === 'type') {
        await brochureService.updateBrochureType(editItem.id, { name: editForm.name });
      } else if (editItem.type === 'doc') {
        // Build FormData so file can be sent
        const fd = new FormData();
        fd.append('title', editForm.title);
        if (editForm.file) fd.append('file', editForm.file);
        if (editForm.url?.trim()) fd.append('url', editForm.url.trim());
        await brochureService.updateBrochure(editItem.id, fd);
        const upId = editItem.upId;
        if (upId && universityDocs[upId]) {
          await fetchDocsForUniversity(upId, true);
        }
      }
      toast.success('Updated successfully');
      setEditItem(null);
      await fetchAll();
    } catch (err) { toast.error(err?.response?.data?.message || 'Update failed'); }
  };

  // Derive country → university grouping from uploaded document metadata (for View All tab)
  const universitiesByCountry = useMemo(() => {
    const map = {}; // country -> Map(uniName -> uniId)
    allDocs.forEach(doc => {
      const country = doc.university_program_id?.country || doc._country;
      const uniName = doc.university_program_id?.name || doc._upName;
      const uniId = doc.university_program_id?._id || doc.university_program_id?.id || (typeof doc.university_program_id === 'string' ? doc.university_program_id : null);
      if (country && uniName) {
        if (!map[country]) map[country] = new Map();
        if (!map[country].has(uniName)) map[country].set(uniName, uniId);
      }
    });
    // Convert maps to arrays of objects
    const result = {};
    Object.entries(map).forEach(([c, uniMap]) => {
      result[c] = Array.from(uniMap.entries()).map(([name, id]) => ({ name, _id: id }));
    });
    return result;
  }, [allDocs]);

  // ── Auto-expand Hierarchy items ──
  useEffect(() => {
    if (activeTab === "hierarchy" && !expandedCountry && !hierarchySearch && countries.length > 0) {
      const firstCountry = countries[0];
      setExpandedCountry(firstCountry._id);

      const countryUnis = universitiesByCountry[firstCountry.name] || [];
      if (countryUnis.length > 0) {
        setExpandedUniversity(countryUnis[0]._id);
      }
    }
  }, [activeTab, countries, universitiesByCountry, hierarchySearch]);

  const docCounts = useMemo(() => {
    const counts = {};
    allDocs.forEach(doc => {
      const upId = doc.university_program_id?._id || doc.university_program_id?.id || doc.university_program_id;
      if (upId) counts[upId] = (counts[upId] || 0) + 1;
    });
    return counts;
  }, [allDocs]);

  // filteredCountries — used by Hierarchy tab
  const filteredCountries = useMemo(() => {
    if (!hierarchySearch) return countries;
    const q = hierarchySearch.toLowerCase();
    return countries.filter(c =>
      c.name.toLowerCase().includes(q) ||
      (universityPrograms.some(u => u.country === c.name && u.name.toLowerCase().includes(q)))
    );
  }, [countries, universityPrograms, hierarchySearch]);

  // filteredRecentDocs — shown in Upload Doc tab's Recent Uploads table


  // ── Fetch universities from Custom Programs when country changes ──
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

  // selectedUpId: use custom_uni_ prefix so backend resolves CustomUniversity → UniversityProgram
  const selectedUpId = useMemo(() => {
    if (!uploadCascade.universityId || !uploadCascade.type) return null;
    return `custom_uni_${uploadCascade.universityId}`;
  }, [uploadCascade]);

  const fetchDocsForUniversity = async (upId, force = false) => {
    if (universityDocs[upId] && !force) return;
    setLoadingDocs(p => ({ ...p, [upId]: true }));
    try {
      const res = await brochureService.getBrochuresByUniversity(upId);
      setUniversityDocs(p => ({ ...p, [upId]: res?.data || res || [] }));
    } catch { setUniversityDocs(p => ({ ...p, [upId]: [] })); }
    finally { setLoadingDocs(p => ({ ...p, [upId]: false })); }
  };

  // ── CRUD Handlers ──
  const createType = async (e) => {
    e.preventDefault();
    if (!typeName.trim()) return;
    try {
      await brochureService.createBrochureType({ name: typeName.trim() });
      toast.success("Brochure Type added"); setTypeName(""); await fetchAll();
    } catch (err) { toast.error(err?.response?.data?.message || "Failed"); }
  };


  const handleMainUpload = async (e) => {
    e.preventDefault();
    if (!(uploadFields.files?.length > 0) && !uploadFields.url.trim()) {
      toast.error("Please attach a file or enter a URL");
      return;
    }

    // Safety net: for folder/multi-file selection, require explicit user confirmation.
    if ((uploadFields.files?.length > 0) && !isFileSelectionConfirmed) {
      setFileSelectionConfirm({
        files: uploadFields.files,
        source: uploadFields.source || "files",
      });
      return;
    }

    const upId = selectedUpId;
    if (!upId) {
      toast.error("Please select a university");
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      const titleBase = uploadFields.title?.trim() || "Document";
      fd.append("title", titleBase);

      if (uploadFields.files?.length > 0) {
        uploadFields.files.forEach((file) => fd.append("files", file));
      }

      if (uploadFields.url.trim()) fd.append("url", uploadFields.url.trim());

      // Auto-assign document_type from the selected Brochure Type name
      const typeObj = types.find(t => (t._id || t.id) === uploadCascade.type);
      if (typeObj) {
        fd.append("document_type", typeObj.name);
        fd.append("brochure_type_id", typeObj._id || typeObj.id);
      }

      // Pass university metadata so backend can persist the UniversityProgram if needed
      fd.append("upName", uploadCascade.universityName);
      fd.append("upCountry", uploadCascade.country);

      await brochureService.createBrochure(upId, fd);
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

  const handleInlineUpload = async (upId) => {
    if (!inlineForm.file || !inlineForm.title) {
      toast.error("Please fill all fields: Title, and File.");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("title", inlineForm.title || inlineForm.file.name);
      fd.append("file", inlineForm.file);

      // Auto-assign document_type from the parent University Program's type
      const up = universityPrograms.find(u => (u._id || u.id) === upId);
      const typeName = up?.brochure_type_id?.name || up?.brochure_type_id; // Handle populated or ID
      if (typeName && typeof typeName === "string") {
        fd.append("document_type", typeName);
      } else if (up?.brochure_type_id?._id) {
        // Find in types array if not populated
        const typeObj = types.find(t => t._id === up.brochure_type_id._id);
        if (typeObj) fd.append("document_type", typeObj.name);
      }

      await brochureService.createBrochure(upId, fd);
      toast.success("Document uploaded");
      setInlineForm({ title: "", file: null });
      setInlineUpload(null);
      // Force refresh both the global list and university documents
      await fetchAll();
      await fetchDocsForUniversity(upId, true);
    } catch (err) { toast.error(err?.response?.data?.message || "Upload failed"); }
    finally { setUploading(false); }
  };

  const toggleUniSelection = (id) => {
    setSelectedUnis(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const _handleSelectAllByCountry = (countryName, isChecked) => {
    // unis are now strings; find upIds from allDocs for this country's universities
    const uniNames = (universitiesByCountry[countryName] || [])
      .filter(uniName => uniName.toLowerCase().includes(universityFilter.toLowerCase()));
    const uniUpIds = uniNames.flatMap(uniName =>
      allDocs
        .filter(d => (d.university_program_id?.country || d._country) === countryName &&
          (d.university_program_id?.name || d._upName) === uniName)
        .map(d => d.university_program_id?._id || d.university_program_id?.id || d.university_program_id)
        .filter(Boolean)
    );
    const uniqueIds = [...new Set(uniUpIds)];

    if (isChecked) {
      setSelectedUnis(prev => {
        const next = [...prev];
        uniqueIds.forEach(id => { if (!next.includes(id)) next.push(id); });
        return next;
      });
    } else {
      setSelectedUnis(prev => prev.filter(id => !uniqueIds.includes(id)));
    }
  };

  const handleAssignmentComplete = () => {
    setSelectedUnis([]);
    setAssignmentModalOpen(false);
    fetchAll(); // Refresh data if needed
  };

  const confirmDelete = async (force = false) => {
    if (!deleteItem) return;
    if (!isTrashView && deleteItem.type === "type" && !force) {
      setShowStrongWarning(true);
      return;
    }
    try {
      if (isTrashView) {
        if (!canManageTrash) {
          toast.error("Only super admin can manage trash.");
          return;
        }
        if (deleteItem.action === "restore") {
          if (deleteItem.type === "type") await brochureService.restoreBrochureType(deleteItem.id);
          else if (deleteItem.type === "doc") await brochureService.restoreBrochure(deleteItem.id);
          toast.success("Restored successfully");
        } else {
          if (deleteItem.type === "type") await brochureService.permanentlyDeleteBrochureType(deleteItem.id);
          else if (deleteItem.type === "doc") await brochureService.permanentlyDeleteBrochure(deleteItem.id);
          toast.success("Permanently deleted");
        }
      } else {
        if (deleteItem.type === "type") await brochureService.deleteBrochureType(deleteItem.id);
        else if (deleteItem.type === "doc") await brochureService.deleteBrochure(deleteItem.id);
        toast.success("Deleted successfully");
      }
      await fetchAll();
    } catch (err) { toast.error(err?.response?.data?.message || "Delete failed"); }
    finally {
      setDeleteItem(null);
      setShowStrongWarning(false);
    }
  };

  if (loadingInit) return (
    <div className="flex justify-center items-center min-h-[60vh]">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600" />
    </div>
  );

  return (
    <div className="p-4 md:p-6 bg-[#f8fafc] min-h-screen w-full max-w-full overflow-x-hidden">
      <PageHeader
        breadcrumbs={[
          { label: "Dashboard", link: "/dashboard" },
          { label: "Educational Database", link: "/brochure/category-type" },
          ...(isTrashView ? [{ label: "Trash" }] : []),
        ]}
      />

      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-black text-slate-900">{isTrashView ? "Brochure Trash" : "Educational Database"}</h1>
          <p className="text-slate-400 text-sm">
            {isTrashView ? "Restore or permanently delete brochure records." : "Hierarchical Master Data & Document Management"}
          </p>
        </div>
        <button onClick={fetchAll} className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-slate-500 hover:bg-slate-50 text-sm font-semibold shadow-sm">
          <FiRefreshCw size={13} /> Refresh
        </button>
      </div>

      {/* ── Stat Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-6">
        {[
          { label: "Doc Types", value: stats.totalBrochureTypes ?? types.length, icon: <FiLayers />, color: "cyan" },
          { label: "Documents", value: stats.totalDocuments ?? allDocs.length, icon: <FiFile />, color: "emerald" },
          { label: "Countries", value: cpCountries.length, icon: <FiGlobe />, color: "blue" },
        ].map(({ label, value, icon, color }) => (
          <StatCard key={label} label={label} value={value} icon={icon} color={color} />
        ))}
      </div>

      {/* ── 3 Tabs ── */}
      <div className="flex gap-1 bg-white border border-slate-200 rounded-lg p-1 mb-6 w-full sm:w-fit overflow-x-auto shadow-sm no-scrollbar">
        {[
          { id: "forms", label: "Forms", icon: <FiAlignLeft size={14} /> },
          { id: "viewall", label: "View All", icon: <FiEye size={14} /> },
          isHierarchyVisible && { id: "hierarchy", label: "Hierarchy", icon: <FiDatabase size={14} /> },
        ].filter(Boolean).map((tab) => (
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

      {/* ═══════════════════════════════════════════════════ */}
      {/* TAB 1: FORMS                                       */}
      {/* ═══════════════════════════════════════════════════ */}
      {activeTab === "forms" && (
        <div className="flex flex-col lg:flex-row gap-5 min-h-[500px] w-full max-w-full">
          {/* Sidebar */}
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

          {/* Form Panel */}
          <div className="flex-1 bg-white rounded-lg border border-slate-100 shadow-sm p-6 min-w-0">
            {/* ── TYPE FORM ── */}
            {activeSidebar === "type" && (
              <FormSection title="Add Brochure Type" icon={<FiLayers />}>
                <form onSubmit={createType} className="flex flex-col sm:flex-row gap-3 mb-6">
                  <input type="text" placeholder="e.g. MBBS Abroad, Scholarship..." value={typeName}
                    onChange={e => setTypeName(e.target.value)}
                    className="flex-1 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20" />
                  <button type="submit" className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg font-bold text-sm hover:bg-indigo-700 flex items-center justify-center gap-1">
                    <FiPlus size={14} /> Add
                  </button>
                </form>
                <DataTable
                  columns={["#", "Type Name", "Universities", "Docs", "Status", "Actions"]}
                  rows={types.map((t, i) => {
                    // Calculate unique universities that have documents of this type
                    const typeDocs = allDocs.filter(d => isDocLinkedToType(d, t));
                    const uniqueUnis = new Set(
                      typeDocs.map(d => d.university_program_id?._id || d.university_program_id?.id || (typeof d.university_program_id === 'string' ? d.university_program_id : null))
                        .filter(Boolean)
                    );

                    return [
                      i + 1,
                      t.name,
                      <CountBadge key="uni-cnt" count={uniqueUnis.size} />,
                      <CountBadge key="doc-cnt" count={typeDocs.length} />,
                      <StatusBadge key="s" status={t.status || "active"} />,
                      <div key="act" className="flex items-center gap-2">
                        {!isTrashView && (
                          <button onClick={() => setEditItem({ type: "type", id: t._id || t.id, name: t.name })} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"><FiEdit size={16} /></button>
                        )}
                        <button
                          onClick={() => setDeleteItem({
                            type: "type",
                            id: t._id || t.id,
                            label: t.name,
                            docCount: typeDocs.length,
                            action: isTrashView ? "restore" : "delete",
                          })}
                          className={`p-2 rounded-lg transition-all ${isTrashView ? "text-slate-400 hover:text-emerald-600 hover:bg-emerald-50" : "text-slate-400 hover:text-red-600 hover:bg-red-50"}`}
                          title={isTrashView ? "Restore" : "Delete"}
                        >
                          {isTrashView ? <FiRotateCcw size={16} /> : <FiTrash2 size={16} />}
                        </button>
                        {isTrashView && (
                          <button
                            onClick={() => setDeleteItem({ type: "type", id: t._id || t.id, label: t.name, docCount: typeDocs.length, action: "permanent" })}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                            title="Delete Permanently"
                          >
                            <FiTrash2 size={16} />
                          </button>
                        )}
                      </div>
                    ];
                  })}
                />
              </FormSection>
            )}



            {/* ── UPLOAD FORM ── */}
            {activeSidebar === "upload" && (
              <FormSection title="Upload Document" icon={<FiUploadCloud />}>
                <form onSubmit={handleMainUpload} className="space-y-5">
                  {/* Cascade Row */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                    <div>
                      <label className="form-label">Country {loadingCpCountries && <FiRefreshCw className="inline animate-spin ml-1 text-slate-400" size={10} />}</label>
                      <select value={uploadCascade.country}
                        onChange={e => setUploadCascade({ country: e.target.value, universityId: "", universityName: "", type: "" })}
                        className="form-select text-xs sm:text-sm">
                        <option value="">Select Country</option>
                        {cpCountries.map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="form-label">University {loadingUnis && <FiRefreshCw className="inline animate-spin ml-1 text-slate-400" size={10} />}</label>
                      <select
                        value={uploadCascade.universityId}
                        onChange={e => {
                          const uni = cpUniversities.find(u => (u._id || u.id) === e.target.value);
                          setUploadCascade(p => ({ ...p, universityId: e.target.value, universityName: uni?.university_name || "", type: "" }));
                        }}
                        disabled={!uploadCascade.country || loadingUnis}
                        className="form-select text-xs sm:text-sm">
                        <option value="">Select University</option>
                        {cpUniversities.map(u => (
                          <option key={u._id || u.id} value={u._id || u.id}>{u.university_name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="form-label">Document Type</label>
                      <select value={uploadCascade.type}
                        onChange={e => setUploadCascade(p => ({ ...p, type: e.target.value }))}
                        disabled={!uploadCascade.universityId} className="form-select text-xs sm:text-sm">
                        <option value="">Select</option>
                        {types.map(t => <option key={t._id} value={t._id || t.id}>{t.name}</option>)}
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

                  {/* Upload fields — visible only when all 3 filters are selected */}
                  {uploadCascade.universityId && uploadCascade.type && (
                    <div className="space-y-3 pt-3 border-t border-slate-100">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="form-label">Title</label>
                          <input type="text" placeholder="Document title..." value={uploadFields.title}
                            onChange={e => setUploadFields(p => ({ ...p, title: e.target.value }))} className="form-input" />
                        </div>
                        <div>
                          <label className="form-label">Physical File Asset <span className="text-slate-400 text-[10px] font-normal">(select files or whole folder, video max 100MB per file)</span></label>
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
                                onChange={(e) => {
                                  handleMainFilesSelection(e.target.files, "files");
                                }}
                                className="hidden"
                              />
                              <input
                                id="main-folder-upload"
                                type="file"
                                multiple
                                webkitdirectory="true"
                                directory="true"
                                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.rtf,image/*,video/*"
                                onChange={(e) => {
                                  handleMainFilesSelection(e.target.files, "folder");
                                }}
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
                        <label className="form-label">External Document URL <span className="text-slate-400 text-[10px] font-normal">(use for links to external files)</span></label>
                        <input
                          type="url"
                          placeholder="https://example.com/document.pdf"
                          value={uploadFields.url}
                          onChange={e => setUploadFields(p => ({ ...p, url: e.target.value }))}
                          className="form-input"
                        />
                      </div>
                      {!(uploadFields.files?.length > 0) && !uploadFields.url.trim() && (
                        <p className="text-xs text-amber-500">⚠ Please attach a file or enter a URL — at least one is required.</p>
                      )}
                    </div>
                  )}

                  {uploadCascade.universityId && (
                    <div className="flex justify-end">
                      <button type="submit" disabled={uploading || (!(uploadFields.files?.length > 0) && !uploadFields.url.trim())}
                        className="btn-primary disabled:opacity-50">
                        {uploading ? <span className="animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white" /> : <FiCheckCircle />}
                        {uploading ? "Uploading..." : "Upload Document"}
                      </button>
                    </div>
                  )}
                </form>

                {/* Recent Uploads Table */}
                <div className="mt-8 pt-6 border-t border-slate-100">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-sm font-black text-slate-700">
                      Recent Uploads
                      {filteredRecentDocs.length > 0 && <span className="ml-2 px-2 py-0.5 bg-indigo-50 text-indigo-600 text-[10px] font-bold rounded-full">{filteredRecentDocs.length}</span>}
                    </p>
                    {/* View All button removed - now redundant */}
                  </div>

                  {loadingRecent ? (
                    <div className="flex justify-center py-6">
                      <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600" />
                    </div>
                  ) : filteredRecentDocs.length === 0 ? (
                    <p className="text-center text-slate-400 text-sm py-6">
                      {uploadCascade.country ? `No documents found for ${uploadCascade.country}.` : "No documents uploaded yet."}
                    </p>
                  ) : (
                    <div className="w-full max-w-full overflow-x-auto rounded-lg border border-slate-100 no-scrollbar">
                      <table className="w-full text-sm text-left min-w-max">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-100">
                            {["Sr. No.", "Date", "Country", "University", "Brochure Type", "Title", "File", "URL", "Actions"].map(col => (
                              <th key={col} className="px-4 py-3 text-xs font-black uppercase tracking-widest text-slate-400 whitespace-nowrap">{col}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {filteredRecentDocs.map((doc, i) => {
                            const localFile = doc.fileUrl ? getFullUrl(doc.fileUrl) : null;
                            const externalUrl = (doc.url && doc.url.startsWith('http')) ? doc.url : null;
                            const fileUrl = localFile || externalUrl;
                            const country = doc.university_program_id?.country || doc._country || "—";
                            const university = doc.university_program_id?.name || doc._upName || "—";
                            const brochureType = doc.document_type || "—";
                            const upId = doc.university_program_id?._id || doc.university_program_id?.id || (typeof doc.university_program_id === 'string' ? doc.university_program_id : null);

                            return (
                              <tr key={doc._id || i} className="hover:bg-slate-50/60 transition-colors">
                                <td className="px-4 py-3 text-slate-400 font-bold text-sm">{i + 1}</td>
                                <td className="px-4 py-3 text-slate-500 font-bold text-sm whitespace-nowrap">{new Date(doc.createdAt).toLocaleDateString('en-GB')}</td>

                                {/* Country */}
                                <td className="px-4 py-3 text-slate-600 font-semibold text-sm whitespace-nowrap">{country}</td>

                                {/* University */}
                                <td className="px-4 py-3 text-slate-700 font-bold text-base whitespace-nowrap">{university}</td>

                                {/* Brochure Type */}
                                <td className="px-4 py-3 text-slate-600 font-semibold text-sm whitespace-nowrap">
                                  {brochureType}
                                </td>

                                {/* Title */}
                                <td className="px-4 py-3">
                                  <span className="text-slate-700 font-bold text-sm truncate max-w-[150px]">{doc.title || doc.name || "—"}</span>
                                </td>

                                {/* File (View, Download) */}
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2 justify-center">
                                    {fileUrl ? (
                                      <>
                                        <a href={fileUrl} target="_blank" rel="noopener noreferrer"
                                          className="p-2 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-600 hover:text-white transition-all shadow-sm" title="View">
                                          <FiEye size={15} />
                                        </a>
                                        {localFile && (
                                          <a href={localFile} download
                                            className="p-2 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-600 hover:text-white transition-all shadow-sm" title="Download">
                                            <FiDownload size={15} />
                                          </a>
                                        )}
                                      </>
                                    ) : (
                                      <span className="text-slate-300 text-[10px]">No file</span>
                                    )}
                                  </div>
                                </td>

                                {/* URL (Copy URL) */}
                                <td className="px-4 py-3 text-center">
                                  {fileUrl ? (
                                    <button
                                      onClick={async () => {
                                        const copied = await copyText(fileUrl);
                                        if (copied) toast.success("URL copied");
                                        else toast.error("Failed to copy URL");
                                      }}
                                      className="flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-50 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all border border-slate-100 text-xs font-bold"
                                      title="Copy URL"
                                    >
                                      <FiCopy size={14} />
                                      <span>Copy URL</span>
                                    </button>
                                  ) : <span className="text-slate-300 text-xs">—</span>}
                                </td>

                                {/* Actions (Edit, Delete) */}
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2">
                                    {isAdmin && (
                                      <>
                                        {!isTrashView && (
                                          <button
                                            onClick={() => setEditItem({ type: "doc", id: doc._id, upId: upId, data: doc })}
                                            className="cursor-pointer p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                                            title="Edit"
                                          >
                                            <FiEdit size={16} />
                                          </button>
                                        )}
                                        <button
                                          onClick={() => setDeleteItem({ type: "doc", id: doc._id, upId: upId, label: doc.title || doc.name, action: isTrashView ? "restore" : "delete" })}
                                          className={`cursor-pointer p-2 rounded-lg transition-all ${isTrashView ? "text-slate-400 hover:text-emerald-600 hover:bg-emerald-50" : "text-slate-400 hover:text-red-600 hover:bg-red-50"}`}
                                          title={isTrashView ? "Restore" : "Delete"}
                                        >
                                          {isTrashView ? <FiRotateCcw size={16} /> : <FiTrash2 size={16} />}
                                        </button>
                                        {isTrashView && (
                                          <button
                                            onClick={() => setDeleteItem({ type: "doc", id: doc._id, upId: upId, label: doc.title || doc.name, action: "permanent" })}
                                            className="cursor-pointer p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                            title="Delete Permanently"
                                          >
                                            <FiTrash2 size={16} />
                                          </button>
                                        )}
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
                  )}
                </div>
              </FormSection>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════ */}
      {/* TAB 2: VIEW ALL                                    */}
      {/* ═══════════════════════════════════════════════════ */}
      {activeTab === "viewall" && (
        <div className="space-y-6 pb-20">
          {/* Global Search Filters */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center gap-4">
            <div className="relative flex-1 w-full min-w-0 group">
              <FiGlobe className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={18} />
              <input
                type="text"
                placeholder="Filter by Country..."
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
                className="w-full pl-11 pr-10 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:bg-white focus:border-indigo-500 transition-all placeholder:font-semibold placeholder:text-slate-400"
              />
              {countryFilter && (
                <button onClick={() => setCountryFilter("")} className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 hover:bg-slate-200 rounded-lg text-slate-400 transition-colors"><FiX size={14} /></button>
              )}
            </div>

            <div className="relative flex-1 w-full min-w-0 group">
              <FiSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={18} />
              <input
                type="text"
                placeholder="Search University Name..."
                value={universityFilter}
                onChange={(e) => setUniversityFilter(e.target.value)}
                className="w-full pl-11 pr-10 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:bg-white focus:border-indigo-500 transition-all placeholder:font-semibold placeholder:text-slate-400"
              />
              {universityFilter && (
                <button onClick={() => setUniversityFilter("")} className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 hover:bg-slate-200 rounded-lg text-slate-400 transition-colors"><FiX size={14} /></button>
              )}
            </div>
          </div>


          {!viewAllUniversityDetail ? (
            <div className="flex flex-col gap-6">
              {Object.keys(universitiesByCountry)
                .filter(countryName => countryName.toLowerCase().includes(countryFilter.toLowerCase()))
                .map((countryName) => {
                  const unis = (universitiesByCountry[countryName] || []).filter(uni =>
                    uni.name.toLowerCase().includes(universityFilter.toLowerCase())
                  );

                  if (universityFilter && unis.length === 0) return null;

                  return (
                    <div key={countryName} className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-all overflow-hidden group/country">
                      {/* Country Header */}
                      <div className="px-6 py-5 bg-white border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-5 relative">
                        <div className="absolute left-0 top-0 bottom-0 w-1 bg-indigo-600"></div>
                        <div className="flex items-center gap-5">
                          {isAdmin && isViewAllAgentAssign && (
                            <input
                              type="checkbox"
                              className="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                              onChange={(e) => {
                                const countryUnis = unis.map(u => u._id).filter(Boolean);

                                if (e.target.checked) {
                                  setSelectedUnis(prev => [...new Set([...prev, ...countryUnis])]);
                                } else {
                                  setSelectedUnis(prev => prev.filter(id => !countryUnis.includes(id)));
                                }
                              }}
                              checked={unis.length > 0 && unis.every(u => selectedUnis.includes(u._id))}
                            />
                          )}
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-slate-50 text-indigo-600 rounded-2xl flex items-center justify-center border border-slate-100 group-hover/country:bg-indigo-600 group-hover/country:text-white transition-all duration-300">
                              <FiGlobe size={20} />
                            </div>
                            <div className="min-w-0">
                              <span className="font-bold text-slate-900 text-base sm:text-lg tracking-tight block truncate uppercase">{countryName}</span>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">Regional Hub</span>
                                <div className="w-1 h-1 rounded-full bg-slate-300"></div>
                                <span className="text-[9px] font-bold text-indigo-600 uppercase tracking-[0.2em]">{unis.length} Institutions</span>
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-lg border border-indigo-100 italic">
                            <FiActivity size={10} className="animate-pulse" />
                            <span className="text-[10px] font-bold uppercase tracking-widest">Active Region</span>
                          </div>
                        </div>
                      </div>


                      {/* Universities List — unis are string names derived from doc metadata */}
                      <div className="divide-y divide-slate-100">
                        {unis.length === 0 ? (
                          <div className="px-8 py-16 text-center bg-slate-50/30 rounded-2xl border-2 border-dashed border-slate-100 mx-6 my-4">
                            <FiInbox className="mx-auto text-slate-200 mb-3" size={32} />
                            <p className="text-slate-400 text-[10px] font-black uppercase tracking-[0.25em]">No Institutions Found</p>
                            <p className="text-slate-300 text-[9px] font-bold mt-1">Try refining your filtered search</p>
                          </div>
                        ) : (
                          unis.map((uni) => {
                            const uniName = uni.name;
                            const uniUpId = uni._id;
                            const uniDocs = allDocs.filter(d =>
                              (d.university_program_id?.country || d._country) === countryName &&
                              (d.university_program_id?.name || d._upName) === uniName
                            );
                            return (
                              <div key={uniName + (uniUpId || '')} className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between hover:bg-slate-50/80 transition-all group/uni gap-5 relative border-l-4 border-l-transparent hover:border-l-indigo-600">
                                <div className="flex items-center gap-5 flex-1 min-w-0">
                                  {isAdmin && isViewAllAgentAssign && uniUpId && (
                                    <input
                                      type="checkbox"
                                      className="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shadow-sm"
                                      checked={selectedUnis.includes(uniUpId)}
                                      onChange={() => toggleUniSelection(uniUpId)}
                                    />
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <p className="font-bold text-slate-800 truncate text-[15px] sm:text-base group-hover/uni:text-indigo-600 transition-colors leading-tight">{uniName}</p>
                                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                                      <div className="flex items-center gap-1.5 px-2 py-0.5 bg-white rounded border border-slate-200 shadow-sm">
                                        <FiFileText size={10} className="text-slate-400" />
                                        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-600">{uniDocs.length} Assets</span>
                                      </div>
                                      {uniUpId && assignmentStats.find(s => s._id === uniUpId) && (
                                        <div className="flex items-center gap-1.5 px-2 py-0.5 bg-emerald-50 rounded border border-emerald-100 shadow-sm">
                                          <FiUsers size={10} className="text-emerald-500" />
                                          <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-700">
                                            {assignmentStats.find(s => s._id === uniUpId)?.count || 0} Agents
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-3">
                                  {uniUpId && (
                                    <>
                                      {isAdmin && isViewAllAgentAssign && (
                                        <button
                                          onClick={() => {
                                            setSelectedUnis([uniUpId]);
                                            setAssignmentModalOpen(true);
                                          }}
                                          className="p-2.5 bg-white text-slate-600 rounded-xl hover:bg-indigo-600 hover:text-white transition-all border border-slate-200 hover:border-indigo-600 shadow-sm flex items-center gap-2 group/btn"
                                          title="Assign Agent"
                                        >
                                          <FiUserPlus size={14} className="group-hover/btn:scale-110 transition-transform" />
                                          <span className="text-[10px] font-bold uppercase tracking-wider hidden sm:inline">Assign</span>
                                        </button>
                                      )}
                                      <button
                                        onClick={() => navigate(`/brochure/university/${uniUpId}`)}
                                        className="p-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-all border border-indigo-600 shadow-md shadow-indigo-100 flex items-center gap-2 group/btn"
                                        title="Explore Institution"
                                      >
                                        <FiExternalLink size={14} className="group-hover/btn:scale-110 transition-transform" />
                                        <span className="text-[10px] font-bold uppercase tracking-widest hidden lg:inline">Details</span>
                                      </button>
                                    </>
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
          ) : null}
        </div>
      )
      }

      {/* ═══════════════════════════════════════════════════ */}
      {/* TAB 3: HIERARCHY                                   */}
      {/* ═══════════════════════════════════════════════════ */}
      {
        isHierarchyVisible && activeTab === "hierarchy" && (
          <div className="space-y-4 w-full pb-20">
            {/* Search Filter Strip */}
            <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm flex flex-col sm:flex-row items-center gap-3 w-full max-w-full overflow-hidden">
              <div className="relative flex-1 w-full min-w-0">
                <FiSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <input
                  type="text"
                  placeholder="Search by Country or University..."
                  value={hierarchySearch}
                  onChange={(e) => setHierarchySearch(e.target.value)}
                  className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-100 rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/10 placeholder:text-slate-400"
                />
                {hierarchySearch && (
                  <button
                    onClick={() => setHierarchySearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 hover:bg-slate-200 rounded-full text-slate-400 transition-colors"
                  >
                    <FiX size={14} />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-widest bg-slate-50 px-4 py-2.5 rounded-lg border border-slate-100 italic shrink-0">
                <FiDatabase className="text-indigo-500" /> Quick Filter Active
              </div>
            </div>

            {filteredCountries.length === 0 && (
              <div className="text-center text-slate-400 py-16 bg-white rounded-lg border border-slate-100 shadow-sm">
                <FiGlobe className="mx-auto mb-3 opacity-20" size={30} />
                <p className="text-sm">No results matching "{hierarchySearch}"</p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3">
              {filteredCountries.map((country) => {
                const unis = universitiesByCountry[country.name] || [];
                const isExpanded = expandedCountry === country._id || (hierarchySearch && unis.length > 0);

                return (
                  <div key={country._id} className={`bg-white rounded-lg border transition-all duration-200 overflow-hidden ${isExpanded ? "border-indigo-100 shadow-sm" : "border-slate-100"}`}>
                    {/* Country Row */}
                    <div className="flex items-center gap-0 w-full">
                      {isAdmin && isViewAllAgentAssign && (
                        <div className="pl-6 flex items-center justify-center">
                          <input
                            type="checkbox"
                            className="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shadow-sm"
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              const countryUnis = unis.map(u => u._id).filter(Boolean);
                              if (e.target.checked) {
                                setSelectedUnis(prev => [...new Set([...prev, ...countryUnis])]);
                              } else {
                                setSelectedUnis(prev => prev.filter(id => !countryUnis.includes(id)));
                              }
                            }}
                            checked={unis.length > 0 && unis.every(u => selectedUnis.includes(u._id))}
                          />
                        </div>
                      )}
                      <button
                        className={`flex-1 flex items-center justify-between px-6 py-5 transition-all ${isExpanded ? "bg-indigo-50/40 border-b border-blue-100" : "hover:bg-slate-50/80"}`}
                        onClick={() => { setExpandedCountry(isExpanded ? null : country._id); setExpandedUniversity(null); }}
                      >
                      <div className="flex items-center gap-5">
                        <div className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all duration-300 ${isExpanded ? "bg-indigo-600 text-white shadow-lg shadow-indigo-200" : "bg-slate-50 text-indigo-600 border border-slate-100"}`}>
                          <FiGlobe size={20} />
                        </div>
                        <div className="text-left">
                          <span className={`font-bold tracking-tight block transition-colors duration-300 uppercase ${isExpanded ? "text-slate-900 text-base sm:text-lg" : "text-slate-800 text-base"}`}>
                            {country.name}
                          </span>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                              {unis.length} Institutions
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className={`p-1.5 rounded-lg transition-all duration-300 ${isExpanded ? "bg-indigo-50 text-indigo-600 rotate-180" : "bg-slate-50 text-slate-300"}`}>
                        <FiChevronDown size={18} />
                      </div>
                    </button>
                  </div>

                    {/* Universities List */}
                    {isExpanded && (
                      <div className="p-4 space-y-3 bg-slate-50/20">
                        {unis.length === 0 && (
                          <p className="text-slate-400 text-sm text-center py-8 bg-white/50 rounded-lg border border-dashed border-slate-200">No universities found in {country.name}.</p>
                        )}
                        <div className="grid grid-cols-1 gap-3">
                          {unis.map((up) => {
                            const upId = up._id || up.id;
                            const isUniExpanded = expandedUniversity === upId;
                            const isSelected = selectedUnis.includes(upId);
                            const docs = universityDocs[upId] || [];
                            const showUpload = inlineUpload === upId;

                            return (
                              <div key={upId} className={`bg-white rounded-lg border transition-all ${isUniExpanded ? "border-indigo-200 shadow-sm" : "border-slate-100 hover:border-slate-200"}`}>
                                {/* University Header Row */}
                                <div className="flex items-center gap-5 p-5 transition-all">
                                  <div className="relative flex items-center justify-center">
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={() => toggleUniSelection(upId)}
                                      onClick={(e) => e.stopPropagation()}
                                      className="w-5 h-5 rounded-lg border-slate-200 text-indigo-600 focus:ring-indigo-500 cursor-pointer transition-all shadow-sm"
                                    />
                                  </div>

                                    <div className="flex items-center gap-5 flex-1 text-left min-w-0">
                                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-300 shrink-0 ${isUniExpanded ? "bg-indigo-600 text-white shadow-md shadow-indigo-100" : "bg-slate-50 text-slate-400"}`}>
                                        <FiGrid size={18} />
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <span className={`font-bold text-[15px] sm:text-base block truncate transition-colors duration-300 leading-tight ${isUniExpanded ? "text-indigo-900" : "text-slate-700"}`}>
                                          {up.name}
                                        </span>
                                        <div className="flex flex-wrap items-center gap-2 mt-1.5">
                                          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-white border border-slate-200 rounded-lg shadow-sm">
                                            <FiLayers size={10} className="text-slate-400" />
                                            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-600">{up.brochure_type_id?.name || "Standard"}</span>
                                          </div>
                                          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-indigo-50 border border-indigo-100 rounded-lg">
                                            <FiFileText size={10} className="text-indigo-600" />
                                            <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-600">{docCounts[upId] || 0} Assets</span>
                                          </div>
                                          {up.assignedAgentsCount > 0 && (
                                            <div className="flex items-center gap-1.5 px-2 py-0.5 bg-emerald-50 border border-emerald-100 rounded-lg">
                                              <FiUsers size={10} className="text-emerald-600" />
                                              <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-600">{up.assignedAgentsCount} Agents</span>
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    </div>

                                  <div className="flex items-center gap-2">
                                    {isAdmin && (
                                      <>
                                        <button
                                          onClick={() => {
                                            setSelectedUnis([upId]);
                                            setAssignmentModalOpen(true);
                                          }}
                                          className="p-2.5 bg-white text-slate-500 rounded-xl hover:bg-indigo-600 hover:text-white transition-all border border-slate-200 hover:border-indigo-600 shadow-sm flex items-center gap-2"
                                          title="Assign Agent"
                                        >
                                          <FiUserPlus size={14} />
                                          <span className="text-[10px] font-bold uppercase tracking-wider hidden lg:inline">Assign</span>
                                        </button>
                                        <button
                                          onClick={() => setInlineUpload(showUpload ? null : upId)}
                                          className={`p-2 rounded-lg transition-all duration-200 border ${showUpload ? "bg-amber-50 border-amber-200 text-amber-600" : "bg-white border-slate-100 text-slate-400 hover:bg-slate-900 hover:text-white"}`}
                                          title="Add New Document"
                                        >
                                          {showUpload ? <FiX size={16} /> : <FiPlus size={16} />}
                                        </button>
                                      </>
                                    )}
                                    <button
                                      onClick={() => {
                                        const next = isUniExpanded ? null : upId;
                                        setExpandedUniversity(next);
                                        if (next) fetchDocsForUniversity(next);
                                      }}
                                      className={`p-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-all border border-indigo-600 shadow-md shadow-indigo-100 flex items-center gap-2 group/btn`}
                                      title="Explore Institution"
                                    >
                                      <FiExternalLink size={14} />
                                      <span className="text-[10px] font-bold uppercase tracking-wider hidden lg:inline">Details</span>
                                    </button>
                                  </div>
                                </div>

                                {/* Inline Upload Form */}
                                {showUpload && (
                                  <div className="px-4 pb-4 pt-0">
                                    <div className="bg-indigo-50/50 p-4 rounded-lg space-y-4 border border-indigo-100 shadow-sm text-slate-900">
                                      <p className="text-xs font-black text-indigo-600 uppercase tracking-widest flex items-center gap-2 border-b border-indigo-100 pb-2">
                                        <FiUploadCloud className="text-indigo-600" /> Direct Upload to {up.name}
                                      </p>
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-end">

                                        {/* Title */}
                                        <div className="space-y-1.5">
                                          <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">Document Title</label>
                                          <input
                                            type="text"
                                            placeholder="Enter Display Title..."
                                            value={inlineForm.title}
                                            onChange={e => setInlineForm(p => ({ ...p, title: e.target.value }))}
                                            className="w-full px-4 py-2.5 bg-white border border-indigo-100 rounded-lg text-sm font-bold text-slate-700 focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all"
                                          />
                                        </div>

                                        {/* Attachment */}
                                        <div className="space-y-1.5">
                                          <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">File Attachment</label>
                                          <div className="relative group">
                                            <input
                                              type="file"
                                              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.rtf,image/*,video/*"
                                              onChange={(e) => {
                                                const selectedFile = e.target.files?.[0];
                                                if (!validateSelectedFile(selectedFile)) {
                                                  e.target.value = "";
                                                  return;
                                                }
                                                setInlineForm(p => ({ ...p, file: selectedFile }));
                                              }}
                                              className="absolute inset-0 opacity-0 cursor-pointer z-10"
                                            />
                                            <div className={`flex items-center gap-2 px-4 py-2.5 border rounded-lg text-sm font-bold transition-all ${inlineForm.file ? "bg-indigo-50 border-indigo-200 text-indigo-600" : "bg-white border border-indigo-100 text-slate-400 group-hover:bg-slate-50"}`}>
                                              <FiFile size={16} />
                                              <span className="truncate">{inlineForm.file?.name || "Choose file"}</span>
                                            </div>
                                          </div>
                                          <p className="text-[10px] text-slate-400 font-semibold ml-1">Video max size: 100MB</p>
                                        </div>

                                      </div>

                                      <div className="flex justify-end gap-3 pt-2">
                                        <button
                                          onClick={() => setInlineUpload(null)}
                                          className="px-6 py-2 text-xs font-black text-slate-400 hover:text-slate-600 uppercase tracking-widest transition-all"
                                        >
                                          Cancel
                                        </button>
                                        <button
                                          onClick={() => handleInlineUpload(upId)}
                                          disabled={uploading || !inlineForm.file || !inlineForm.title}
                                          className="px-10 py-2 bg-indigo-600 text-white rounded-lg text-xs font-black uppercase tracking-widest hover:bg-indigo-700 disabled:opacity-30 shadow-lg shadow-indigo-100 transition-all flex items-center gap-2"
                                        >
                                          {uploading ? <FiRefreshCw className="animate-spin" size={12} /> : <FiCheck size={12} />}
                                          {uploading ? "Uploading..." : "Save Document"}
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {/* Document List - Grouped by Category */}
                                {isUniExpanded && (
                                  <div className="px-4 pb-5 pt-0 border-t border-slate-50 mt-2 space-y-6">
                                    {loadingDocs[upId] ? (
                                      <div className="flex justify-center py-10">
                                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
                                      </div>
                                    ) : docs.length > 0 ? (
                                      <div className="space-y-6 mt-4">
                                        {/* Document List - Grouped by Parent's Brochure Type */}
                                        {(() => {
                                          const parentType = up.brochure_type_id?.name ||
                                            types.find(t => (t._id || t.id) === (up.brochure_type_id?._id || up.brochure_type_id))?.name ||
                                            "Other";

                                          return [...types, { name: "Other" }].map((type, tIdx) => {
                                            const typeDocs = docs.filter(d => {
                                              const dType = d.document_type;
                                              // Match either document's own type OR fallback to parent program's type
                                              if (dType && dType !== "general" && dType !== "Other") {
                                                return isDocLinkedToType(d, type);
                                              }
                                              return parentType === type.name;
                                            });
                                            if (typeDocs.length === 0) return null;

                                            // Cycle through colors for dynamic types
                                            const colors = ["blue", "indigo", "purple", "cyan", "emerald", "amber", "rose"];
                                            const color = colors[tIdx % colors.length];
                                            return (
                                              <div key={type.name || tIdx} className="space-y-3">
                                                <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 rounded-lg w-fit border border-slate-100">
                                                  <span className={`w-2 h-2 rounded-full bg-${color}-500`} />
                                                  <span className="text-[10px] font-black uppercase tracking-[0.15em] text-slate-500">
                                                    {type.name}
                                                  </span>
                                                  <span className="text-[10px] font-bold text-slate-400">
                                                    ({typeDocs.length})
                                                  </span>
                                                </div>

                                                <div className="w-full max-w-full overflow-x-auto rounded-lg border border-slate-100 shadow-sm bg-white no-scrollbar">
                                                  <table className="w-full text-left text-sm min-w-max">
                                                    <thead className="bg-[#fcfdff]">
                                                      <tr className="border-b border-slate-100">
                                                        <th className="px-5 py-3 font-black text-slate-400 uppercase tracking-widest text-xs w-16 whitespace-nowrap">Sr. No.</th>
                                                        <th className="px-5 py-3 font-black text-slate-400 uppercase tracking-widest text-xs w-32 whitespace-nowrap">Date</th>
                                                        <th className="px-5 py-3 font-black text-slate-400 uppercase tracking-widest text-xs whitespace-nowrap">Title</th>
                                                        <th className="px-5 py-3 font-black text-slate-400 uppercase tracking-widest text-xs text-center w-32 whitespace-nowrap">File (view/dl)</th>
                                                        <th className="px-5 py-3 font-black text-slate-400 uppercase tracking-widest text-xs text-center w-40 whitespace-nowrap">Url</th>
                                                        <th className="px-5 py-3 font-black text-slate-400 uppercase tracking-widest text-xs text-center w-32 whitespace-nowrap">Action</th>
                                                      </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-50">
                                                      {typeDocs.map((doc, idx) => {
                                                        const localFile = doc.fileUrl ? getFullUrl(doc.fileUrl) : null;
                                                        const externalUrl = (doc.url && doc.url.startsWith('http')) ? doc.url : null;
                                                        const urlToOpen = localFile || externalUrl;
                                                        const date = doc.createdAt ? new Date(doc.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : "—";

                                                        return (
                                                          <tr key={doc._id} className="hover:bg-slate-50/50 transition-colors group">
                                                            <td className="px-5 py-4 font-bold text-slate-400 text-sm">{idx + 1}</td>
                                                            <td className="px-5 py-4 text-slate-500 font-bold text-sm whitespace-nowrap">{date}</td>
                                                            <td className="px-5 py-4">
                                                              <span className="font-bold text-slate-700 text-base line-clamp-1">{doc.title || doc.name}</span>
                                                            </td>
                                                            <td className="px-5 py-4">
                                                              <div className="flex items-center justify-center gap-2">
                                                                {urlToOpen ? (
                                                                  <>
                                                                    <a href={urlToOpen} target="_blank" rel="noopener noreferrer" className="p-2 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-600 hover:text-white transition-all shadow-sm" title="View">
                                                                      <FiEye size={16} />
                                                                    </a>
                                                                    {localFile && (
                                                                      <a href={localFile} download className="p-2 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-emerald-600 hover:text-white transition-all shadow-sm" title="Download">
                                                                        <FiDownload size={16} />
                                                                      </a>
                                                                    )}
                                                                  </>
                                                                ) : (
                                                                  <span className="text-slate-300 text-[10px]">No file</span>
                                                                )}
                                                              </div>
                                                            </td>
                                                            <td className="px-5 py-4">
                                                              <div className="flex justify-center">
                                                                {urlToOpen ? (
                                                                  <button
                                                                    onClick={async () => {
                                                                      const copied = await copyText(urlToOpen);
                                                                      if (copied) toast.success("URL copied");
                                                                      else toast.error("Failed to copy URL");
                                                                    }}
                                                                    className="flex items-center gap-2 px-3 py-2 bg-slate-50 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all border border-slate-100 text-xs font-bold"
                                                                    title="Copy Link"
                                                                  >
                                                                    <FiCopy size={15} />
                                                                    <span>Copy URL</span>
                                                                  </button>
                                                                ) : <span className="text-slate-300 text-xs">—</span>}
                                                              </div>
                                                            </td>
                                                            <td className="px-5 py-4">
                                                              <div className="flex justify-center gap-2">
                                                                {!isTrashView && (
                                                                  <button
                                                                    onClick={() => setEditItem({ type: "doc", id: doc._id, upId: upId, data: doc })}
                                                                    className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                                                                    title="Edit"
                                                                  >
                                                                    <FiEdit size={16} />
                                                                  </button>
                                                                )}
                                                                {isAdmin && (
                                                                  <>
                                                                    <button
                                                                      onClick={() => setDeleteItem({ type: "doc", id: doc._id, upId: upId, label: doc.title || doc.name, action: isTrashView ? "restore" : "delete" })}
                                                                      className={`p-2 rounded-lg transition-all ${isTrashView ? "text-slate-400 hover:text-emerald-600 hover:bg-emerald-50" : "text-slate-400 hover:text-rose-600 hover:bg-rose-50"}`}
                                                                      title={isTrashView ? "Restore" : "Delete"}
                                                                    >
                                                                      {isTrashView ? <FiRotateCcw size={14} /> : <FiTrash2 size={14} />}
                                                                    </button>
                                                                    {isTrashView && (
                                                                      <button
                                                                        onClick={() => setDeleteItem({ type: "doc", id: doc._id, upId: upId, label: doc.title || doc.name, action: "permanent" })}
                                                                        className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                                                                        title="Delete Permanently"
                                                                      >
                                                                        <FiTrash2 size={14} />
                                                                      </button>
                                                                    )}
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
                                            );
                                          })
                                        })()}
                                      </div>
                                    ) : (
                                      <div className="text-center py-16 bg-white rounded-3xl border-2 border-dashed border-slate-100 flex flex-col items-center justify-center gap-4 mt-4 shadow-sm">
                                        <div className="p-6 bg-slate-50 rounded-full text-slate-200 border border-slate-100">
                                          <FiFolder size={40} />
                                        </div>
                                        <div className="max-w-[200px]">
                                          <p className="text-slate-600 font-black text-sm uppercase tracking-widest">Repository Empty</p>
                                          <p className="text-slate-400 text-[11px] mt-2 font-medium leading-relaxed italic">No documents currently uploaded for this university.</p>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )
      }

      {/* ── Sticky Bulk Assignment Footer ── */}
      {
        selectedUnis.length > 0 && !assignmentModalOpen && (activeTab === "hierarchy" || (activeTab === "viewall" && isViewAllAgentAssign)) && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 w-[94%] max-w-2xl bg-slate-900/95 text-white rounded-lg p-3 sm:p-4 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4 border border-slate-700 backdrop-blur-md">
            <div className="flex items-center gap-3 sm:gap-4 w-full sm:w-auto">
              <div className="flex-shrink-0 w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center font-black text-lg shadow-lg shadow-indigo-500/20">
                {selectedUnis.length}
              </div>
              <div className="min-w-0">
                <p className="font-bold text-sm sm:text-base leading-none truncate">Universities Selected</p>
                <p className="text-[11px] sm:text-xs text-slate-400 font-bold uppercase tracking-widest mt-1 truncate">Ready for Assignment</p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto justify-end sm:justify-start pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800 sm:border-none">
              <button
                onClick={() => setSelectedUnis([])}
                className="px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold text-slate-400 hover:text-white transition-colors uppercase tracking-wider"
              >
                Clear
              </button>
              <button
                onClick={() => setAssignmentModalOpen(true)}
                className="flex-1 sm:flex-none px-4 sm:px-6 py-2.5 sm:py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs sm:text-sm font-black uppercase tracking-widest transition-all active:scale-95 shadow-lg shadow-indigo-500/20 flex items-center justify-center gap-2"
              >
                <FiUsers size={14} /> Assign
              </button>
            </div>
          </div>
        )
      }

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
            {editItem?.type === "university" ? (
              <>
                <div>
                  <label className="form-label">Country</label>
                  <select value={editForm.country} onChange={e => setEditForm(p => ({ ...p, country: e.target.value }))} className="form-select">
                    {countries.map(c => <option key={c._id} value={c.name}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">University Name</label>
                  <input type="text" value={editForm.name} onChange={e => setEditForm(p => ({ ...p, name: e.target.value }))} className="form-input" />
                </div>
                <div>
                  <label className="form-label">Document Type</label>
                  <select value={editForm.brochure_type_id} onChange={e => setEditForm(p => ({ ...p, brochure_type_id: e.target.value }))} className="form-select">
                    <option value="">Select Type</option>
                    {types.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}
                  </select>
                </div>
              </>
            ) : editItem?.type === 'doc' ? (
              <div className="space-y-4">
                <div>
                  <label className="form-label">Title</label>
                  <input type="text" value={editForm.title} onChange={e => setEditForm(p => ({ ...p, title: e.target.value }))} className="form-input" />
                </div>
                <div>
                  <label className="form-label">Replace Physical File <span className="text-slate-400 font-normal text-[10px]">(leave empty to keep existing, video max 100MB)</span></label>
                  <div className="relative">
                    <input
                      ref={editFileRef}
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.rtf,image/*,video/*"
                      onChange={(e) => {
                        const selectedFile = e.target.files?.[0];
                        if (!validateSelectedFile(selectedFile)) {
                          e.target.value = "";
                          return;
                        }
                        setEditForm(p => ({ ...p, file: selectedFile }));
                      }}
                      className="absolute inset-0 opacity-0 cursor-pointer z-10"
                    />
                    <div className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium transition-all ${editForm.file ? 'bg-indigo-50 border-indigo-300 text-indigo-700' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                      <FiFile size={14} />
                      <span className="truncate">{editForm.file?.name || 'Choose new file...'}</span>
                    </div>
                  </div>
                </div>
                <div>
                  <label className="form-label">External Document URL <span className="text-slate-400 font-normal text-[10px]">(replaces existing URL if provided)</span></label>
                  <input type="url" value={editForm.url} onChange={e => setEditForm(p => ({ ...p, url: e.target.value }))} className="form-input" placeholder="https://example.com/document.pdf" />
                </div>
              </div>
            ) : (
              <div>
                <label className="form-label">Name</label>
                <input type="text" value={editForm.name} onChange={e => setEditForm(p => ({ ...p, name: e.target.value }))} className="form-input" />
              </div>
            )}
            <DialogFooter className="gap-2 sm:gap-0">
              <button type="button" onClick={() => setEditItem(null)} className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-bold hover:bg-slate-50 transition-all">Cancel</button>
              <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-bold hover:bg-indigo-700 transition-all flex items-center gap-2">
                Save Changes
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Upload Source Picker Dialog ── */}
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

      {/* ── File Selection Confirm Dialog ── */}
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

      {/* ── Delete Confirm Dialog ── */}
      <AlertDialog open={!!deleteItem} onOpenChange={o => { if (!o) { setDeleteItem(null); setShowStrongWarning(false); } }}>
        <AlertDialogContent className="rounded-lg max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
              {isTrashView && deleteItem?.action === "restore" ? <FiRotateCcw /> : <FiTrash2 />}
              {isTrashView
                ? (deleteItem?.action === "restore" ? "Confirm Restore" : "Confirm Permanent Delete")
                : (showStrongWarning ? "Final Warning!" : "Confirm Delete")}
            </AlertDialogTitle>
            <AlertDialogDescription className="pt-2">
              {!isTrashView && showStrongWarning ? (
                <div className="p-3 bg-red-50 border border-red-100 rounded-lg space-y-3">
                  <p className="text-red-700 font-bold text-sm">Action Required: Cascade Deletion</p>
                  <p className="text-red-600 text-xs mt-1">
                    {deleteItem?.type === "type" ? (
                      <>
                        <strong>{deleteItem?.label}</strong> contains{" "}
                        <strong>{deleteItem?.docCount || 0}</strong> brochure{(deleteItem?.docCount || 0) === 1 ? "" : "s"}.
                        <br />
                        If you delete this document type, all of those brochures will also be deleted permanently.
                      </>
                    ) : (
                      <>
                        <strong>{deleteItem?.label}</strong> contains{" "}
                        <strong>
                          {deleteItem?.type === "country" ? deleteItem?.upCount : deleteItem?.docCount}
                        </strong>{" "}
                        {deleteItem?.type === "country" ? "university records and associated documents" : "uploaded documents"}.
                        <br />
                        Deleting this {deleteItem?.type} will permanently erase <strong>ALL</strong> of them.
                      </>
                    )}
                  </p>
                  <p className="text-slate-500 text-sm font-semibold">Are you absolutely sure you want to proceed with this deep deletion?</p>
                </div>
              ) : (
                <span>
                  {isTrashView ? (
                    deleteItem?.action === "restore"
                      ? <>Are you sure you want to restore <strong>{deleteItem?.label}</strong>?</>
                      : <>Are you sure you want to permanently delete <strong>{deleteItem?.label}</strong>? This action cannot be undone.</>
                  ) : (
                    <>
                      Are you sure you want to delete <strong>{deleteItem?.label}</strong>?
                      {deleteItem?.type === "type" ? " A second confirmation will be required." : " This action cannot be undone."}
                    </>
                  )}
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2">
            <AlertDialogCancel className="rounded-lg border-slate-200">Cancel</AlertDialogCancel>
            {showStrongWarning ? (
              <button
                onClick={() => confirmDelete(true)}
                className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm font-black shadow-lg shadow-red-200 transition-all active:scale-95"
              >
                {deleteItem?.type === "type"
                  ? `Yes, Delete Type and ${deleteItem?.docCount || 0} Brochure${(deleteItem?.docCount || 0) === 1 ? "" : "s"}`
                  : "Yes, Delete Everything"}
              </button>
            ) : (
              <button
                onClick={() => confirmDelete(false)}
                className={`px-6 py-2 text-white rounded-lg text-sm font-bold transition-all active:scale-95 ${isTrashView && deleteItem?.action === "restore" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-red-600 hover:bg-red-700"}`}
              >
                {isTrashView
                  ? (deleteItem?.action === "restore" ? "Restore" : "Delete Permanently")
                  : (deleteItem?.type === "type" ? "Continue Delete" : "Delete")}
              </button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Agent Assignment Modal (Bulk) ── */}
      <AgentAssignmentModal
        open={assignmentModalOpen}
        onOpenChange={setAssignmentModalOpen}
        selectedUniversityIds={selectedUnis}
        onAssignmentComplete={handleAssignmentComplete}
      />
    </div >
  );
};

// ─────────────────────────────────────────────────────────────────
//  Shared Mini Components
// ─────────────────────────────────────────────────────────────────
const StatCard = ({ label, value, icon, color }) => {
  const colors = {
    blue: "bg-indigo-50 text-indigo-600", indigo: "bg-indigo-50 text-indigo-600",
    purple: "bg-purple-50 text-purple-600", cyan: "bg-cyan-50 text-cyan-600",
    emerald: "bg-emerald-50 text-emerald-600", amber: "bg-amber-50 text-amber-600",
  };
  return (
    <div className="bg-white px-3 sm:px-4 py-2 sm:py-3 rounded-lg shadow-sm border border-slate-100 flex items-center gap-2 sm:gap-3">
      <div className={`p-2 rounded-lg ${colors[color]}`}>{icon}</div>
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

const ViewAllSection = ({ title, count, icon, color, children, hasMore, onLoadMore }) => {
  const [open, setOpen] = useState(false);
  const colors = {
    blue: "bg-indigo-50 text-indigo-600", indigo: "bg-indigo-50 text-indigo-600",
    purple: "bg-purple-50 text-purple-600", cyan: "bg-cyan-50 text-cyan-600",
    emerald: "bg-emerald-50 text-emerald-600", amber: "bg-amber-50 text-amber-600",
  };
  return (
    <div className="bg-white rounded-lg border border-slate-100 shadow-sm overflow-hidden">
      <button className="w-full flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 hover:bg-slate-50 transition-all" onClick={() => setOpen(p => !p)}>
        <div className="flex items-center gap-2 sm:gap-3">
          <span className={`p-1.5 sm:p-2 rounded-lg ${colors[color] || colors.blue}`}>{icon}</span>
          <span className="font-bold text-slate-800 text-sm sm:base">{title}</span>
          <CountBadge count={count} />
        </div>
        <FiChevronDown className={`text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="border-t border-slate-100 overflow-hidden">
          {children}
          {hasMore && (
            <div className="p-4 flex justify-center bg-slate-50/50 border-t border-slate-100">
              <button
                onClick={onLoadMore}
                className="flex items-center gap-2 px-6 py-2 bg-white border border-slate-200 rounded-lg text-slate-600 hover:bg-white hover:border-blue-400 hover:text-indigo-600 text-sm font-bold shadow-sm transition-all active:scale-95"
              >
                <FiPlus size={14} /> Load More (Next 50)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const DataTable = ({ columns, rows }) => (
  <div className="w-full max-w-full overflow-x-auto rounded-lg border border-slate-100">
    <table className="w-full text-sm text-left min-w-max">
      <thead>
        <tr className="bg-slate-50 border-b border-slate-100">
          {columns.map(col => (
            <th key={col} className="px-4 py-3 text-xs font-black uppercase tracking-widest text-slate-400 whitespace-nowrap">{col}</th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-50">
        {rows.length === 0 ? (
          <tr><td colSpan={columns.length} className="text-center py-8 text-slate-400 text-sm">No records found.</td></tr>
        ) : rows.map((row, i) => (
          <tr key={i} className="hover:bg-slate-50/60 transition-colors">
            {row.map((cell, j) => (
              <td key={j} className="px-4 py-3 text-slate-700 font-semibold text-sm whitespace-nowrap">{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const CountBadge = ({ count, label, color = "blue" }) => {
  const colors = {
    blue: "bg-indigo-50 text-indigo-600", amber: "bg-amber-50 text-amber-700",
    green: "bg-green-50 text-green-700", slate: "bg-slate-100 text-slate-600",
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${colors[color] || colors.blue}`}>
      {count} {label || ""}
    </span>
  );
};

const StatusBadge = ({ status }) => (
  <span className={`px-2 py-1 rounded-full text-xs font-bold ${status === "active" ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-500"}`}>
    {status}
  </span>
);

export default BrochureMasterManagement;
