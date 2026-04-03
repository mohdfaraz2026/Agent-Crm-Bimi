import React, { useState, useEffect, useMemo } from 'react';
import { getFullUrl } from '../../utils/helpers';
import { brochureService } from '../../services/brochureService';
import { FiSearch, FiDownload, FiEye, FiBook, FiLayers, FiFolder, FiCopy, FiFileText, FiChevronRight, FiGrid, FiMenu, FiMoreVertical, FiLink, FiPlayCircle, FiX } from 'react-icons/fi';
import { useToast } from '../../components/ui/toast';
import { format } from 'date-fns';
import PageHeader from '../../components/layout/PageHeader';
import { useLocation } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog';

const getFileType = (url) => {
    if (!url) return 'link';
    const lowerUrl = String(url).toLowerCase();
    if (lowerUrl.match(/\.(jpeg|jpg|gif|png|webp|svg|ico)$/i)) return 'image';
    if (lowerUrl.match(/\.(mp4|webm|ogg|mov)$/i)) return 'video';
    if (lowerUrl.match(/drive\.google\.com.*(\/file\/d\/|id=)/i)) return 'gdrive';
    if (lowerUrl.match(/\.(pdf)$/i)) return 'pdf';
    return 'link';
};

const getGDriveEmbedUrl = (url) => {
    if (!url) return url;
    // Format 1: /file/d/ID
    let match = String(url).match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (match && match[1]) {
        return `https://drive.google.com/file/d/${match[1]}/preview`;
    }
    // Format 2: ?id=ID
    match = String(url).match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (match && match[1]) {
        return `https://drive.google.com/file/d/${match[1]}/preview`;
    }
    return url;
};

const AgentBrochures = () => {
    const toast = useToast();
    const location = useLocation();
    const initialOpenPath = location.state?.openPath || {};
    const isMultipleUniversityEnabled =
        String(import.meta.env.VITE_MULTIPLE_UNIVERSITY || '')
            .trim()
            .toLowerCase() === 'true';
    const [universityPrograms, setUniversityPrograms] = useState([]);
    const [brochures, setBrochures] = useState([]);
    const [filteredBrochures, setFilteredBrochures] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [currentPath, setCurrentPath] = useState({
        country: initialOpenPath.country || null,
        university: initialOpenPath.university || null,
        type: initialOpenPath.type || null
    });
    const [activeDropdown, setActiveDropdown] = useState(null);
    const [previewDoc, setPreviewDoc] = useState(null);
    const [isPreviewOpen, setIsPreviewOpen] = useState(false);

    const singleUniversityDefault = useMemo(() => {
        if (isMultipleUniversityEnabled) return null;

        // Prefer real brochure data (what agent can actually open)
        if (brochures.length > 0) {
            const firstBrochure = brochures[0];
            const upRaw = firstBrochure?.university_program_id;
            const up = upRaw && typeof upRaw === 'object' ? upRaw : null;
            const universityId =
                (typeof upRaw === 'string' ? upRaw : null) ||
                up?._id ||
                up?.id ||
                firstBrochure?.universityId ||
                firstBrochure?.university_id ||
                null;

            if (universityId) {
                return {
                    country: firstBrochure?.country || up?.country || null,
                    university: universityId
                };
            }
        }

        // Fallback to first assigned UP only if brochure data is empty
        const firstAssignedUniversity = universityPrograms[0];
        if (!firstAssignedUniversity) return null;

        return {
            country: firstAssignedUniversity.country || null,
            university: firstAssignedUniversity._id || firstAssignedUniversity.id || null
        };
    }, [isMultipleUniversityEnabled, brochures, universityPrograms]);

    // Close dropdown on click outside
    useEffect(() => {
        const handleClickOutside = () => setActiveDropdown(null);
        document.addEventListener('click', handleClickOutside);
        return () => document.removeEventListener('click', handleClickOutside);
    }, []);

    useEffect(() => {
        fetchInitialData();
    }, []);

    useEffect(() => {
        if (isMultipleUniversityEnabled || !singleUniversityDefault?.university) return;

        setCurrentPath((prev) => {
            const nextCountry = singleUniversityDefault.country || prev.country || null;
            const nextUniversity = singleUniversityDefault.university;

            if (prev.country === nextCountry && prev.university === nextUniversity) {
                return prev;
            }

            return {
                ...prev,
                country: nextCountry,
                university: nextUniversity
            };
        });
    }, [isMultipleUniversityEnabled, singleUniversityDefault]);

    useEffect(() => {
        filterBrochures();
    }, [searchQuery, brochures]);

    const fetchInitialData = async () => {
        setLoading(true);
        try {
            // 1. Fetch all assigned university programs (Backend handles filtering via req.userRole)
            const upsResponse = await brochureService.getAllUniversityPrograms();
            const ups = upsResponse?.data || (Array.isArray(upsResponse) ? upsResponse : []);
            setUniversityPrograms(ups);

            // 2. Fetch brochures for all assigned UPs
            // We can fetch them one by one or create a bulk endpoint.
            // For now, let's fetch for each assigned UP concurrently.
            const allBrochuresPromises = ups.map(up =>
                brochureService.getBrochures(up._id || up.id)
                    .then(res => {
                        const bList = res?.data || (Array.isArray(res) ? res : []);
                        // Inject UP info into each brochure for the flat table
                        return bList.map(b => ({
                            ...b,
                            universityName: up.name,
                            country: up.country,
                            typeName: up.brochure_type_id?.name || 'Standard'
                        }));
                    })
                    .catch(err => {
                        console.error(`Error fetching brochures for UP ${up._id}:`, err);
                        return [];
                    })
            );

            const brochuresResult = await Promise.all(allBrochuresPromises);
            const flatBrochures = brochuresResult.flat();

            // Sort by updated date
            flatBrochures.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

            setBrochures(flatBrochures);
            setFilteredBrochures(flatBrochures);
        } catch (error) {
            console.error('Error fetching agent brochures:', error);
            toast.error('Failed to load brochure data');
        } finally {
            setLoading(false);
        }
    };

    const filterBrochures = () => {
        let filtered = [...brochures];

        if (searchQuery.trim() !== '') {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(b =>
                (b.title || '').toLowerCase().includes(query) ||
                (b.universityName || '').toLowerCase().includes(query) ||
                (b.brochure_category_id?.name || '').toLowerCase().includes(query) ||
                (b.country || '').toLowerCase().includes(query) ||
                (b.document_type || '').toLowerCase().includes(query)
            );
        }

        setFilteredBrochures(filtered);
    };

    const handleDownload = (fileUrl, fileName) => {
        if (!fileUrl) {
            toast.error('File not available for download');
            return;
        }

        const fileType = getFileType(fileUrl);
        
        if (fileType === 'gdrive') {
            let match = String(fileUrl).match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
            if (!match) match = String(fileUrl).match(/[?&]id=([a-zA-Z0-9_-]+)/);
            
            if (match && match[1]) {
                const downloadUrl = `https://drive.google.com/uc?export=download&id=${match[1]}`;
                window.open(downloadUrl, '_blank');
                return;
            }
        }

        const fullUrl = getFullUrl(fileUrl);
        const link = document.createElement('a');
        link.href = fullUrl;
        link.download = fileName || 'brochure';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    // Pure File Manager Navigation State
    const [viewMode, setViewMode] = useState('grid'); // 'grid' or 'list'

    // Extract Unique Countries directly from brochures
    const uniqueCountries = useMemo(() => {
        const countries = new Set();
        brochures.forEach(b => {
            if (b.country) countries.add(b.country);
        });
        return Array.from(countries).sort();
    }, [brochures]);

    // Extract Universities in the currently selected country
    const universitiesInCountry = useMemo(() => {
        if (!currentPath.country) return [];
        const unis = new Map();
        brochures.forEach(b => {
            const uniRaw = b.university_program_id;
            const uniId = typeof uniRaw === 'object' && uniRaw !== null ? (uniRaw._id || uniRaw.id) : uniRaw;
            const uniName = b.universityName || (typeof uniRaw === 'object' && uniRaw !== null ? uniRaw.name : null) || 'Unknown University';

            if (b.country === currentPath.country && uniId) {
                unis.set(uniId, uniName);
            }
        });
        return Array.from(unis.entries()).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
    }, [brochures, currentPath.country]);

    // Breadcrumb navigation
    const breadcrumbs = useMemo(() => {
        const list = [{ label: 'Home', icon: FiFolder, path: { ...currentPath, university: null, type: null } }];

        if (currentPath.university) {
            const uni = universityPrograms.find(u => (u._id || u.id) === currentPath.university);
            list.push({ label: uni?.name || 'University', icon: FiBook, path: { ...currentPath, type: null } });
        }
        if (currentPath.type) {
            list.push({ label: currentPath.type, icon: FiLayers, path: currentPath });
        }
        return list;
    }, [currentPath, universityPrograms]);

    // Hierarchical grouping (Pre-processed for current view)
    const viewData = useMemo(() => {
        const groups = {};
        const uniqueTracker = {}; // For multi-level unique counting

        filteredBrochures.forEach(brochure => {
            const country = brochure.country || 'Other';
            const uniRaw = brochure.university_program_id;
            const uniId = typeof uniRaw === 'object' && uniRaw !== null ? (uniRaw._id || uniRaw.id) : uniRaw;
            const uniName = brochure.universityName || (typeof uniRaw === 'object' && uniRaw !== null ? uniRaw.name : null) || 'Unknown University';
            const docType = brochure.document_type || 'General';

            // Filter by current path
            if (currentPath.country && country !== currentPath.country) return;
            if (currentPath.university && uniId !== currentPath.university) return;

            if (currentPath.type) {
                // Open files directly when a document type is preselected.
                if (docType === currentPath.type) {
                    if (!groups.files) groups.files = [];
                    groups.files.push(brochure);
                }
            } else if (!currentPath.university) {
                // Count unique document types (Categories) per university
                if (!groups[uniId]) {
                    groups[uniId] = { name: uniName, count: 0 };
                    uniqueTracker[uniId] = new Set();
                }
                uniqueTracker[uniId].add(docType);
                groups[uniId].count = uniqueTracker[uniId].size;
            } else {
                // Show document types in selected university
                groups[docType] = (groups[docType] || 0) + 1;
            }
        });
        return groups;
    }, [filteredBrochures, currentPath]);

    const navigateTo = (path) => {
        let nextPath = path;

        if (!isMultipleUniversityEnabled && singleUniversityDefault?.university) {
            nextPath = {
                ...nextPath,
                country: nextPath.country || singleUniversityDefault.country,
                university: nextPath.university || singleUniversityDefault.university
            };
        }

        setCurrentPath(nextPath);
        setSearchQuery(''); // Clear search on navigation
    };

    const copyToClipboard = (text) => {
        navigator.clipboard.writeText(text);
        toast.success("URL copied");
    };

    return (
        <div className="p-4 sm:p-6 bg-[#F8FAFC] min-h-screen">
            <div className="max-w-7xl mx-auto">
                <PageHeader
                    breadcrumbs={[
                        { label: 'Dashboard', link: '/dashboard' },
                        { label: 'File Manager' },
                    ]}
                />

                {/* Explorer Header */}
                <div className="mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-black text-slate-800 flex items-center gap-2">
                            <FiFolder className="text-primary-600" />
                            Brochure Details
                        </h1>
                        <p className="text-slate-500 text-sm mt-1 font-medium">
                            Official University Brochure Details
                        </p>
                    </div>

                    {/* View Toggle */}
                    <div className="flex items-center bg-white p-1 rounded-xl border border-slate-200 shadow-sm w-fit">
                        <button
                            onClick={() => setViewMode('list')}
                            className={`p-2 rounded-lg transition-all flex items-center gap-2 ${viewMode === 'list'
                                ? "bg-slate-100 text-primary-600 shadow-inner"
                                : "text-slate-400 hover:text-slate-600"
                                }`}
                            title="List View"
                        >
                            <FiMenu size={18} />
                        </button>
                        <button
                            onClick={() => setViewMode('grid')}
                            className={`p-2 rounded-lg transition-all flex items-center gap-2 ${viewMode === 'grid'
                                ? "bg-slate-100 text-primary-600 shadow-inner"
                                : "text-slate-400 hover:text-slate-600"
                                }`}
                            title="Grid View"
                        >
                            <FiGrid size={18} />
                        </button>
                    </div>
                </div>

                {/* Quick Access Filters */}
                {isMultipleUniversityEnabled && (
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-5 mb-6">
                        <h2 className="text-sm font-black text-slate-800 mb-4 flex items-center gap-2">
                            <FiLayers className="text-primary-500" /> Quick Access
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                            {/* Country Filter */}
                            <div>
                                <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest mb-2">Select Country</label>
                                <select
                                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none transition-all cursor-pointer"
                                    value={currentPath.country || ''}
                                    onChange={(e) => navigateTo({ country: e.target.value || null, university: null, type: null })}
                                >
                                    <option value="">Select Country</option>
                                    {uniqueCountries.map(c => <option key={c} value={c}>{c}</option>)}
                                </select>
                            </div>

                            {/* University Selector */}
                            <div className={`transition-all duration-300 ${!currentPath.country ? "opacity-50 pointer-events-none" : "opacity-100"}`}>
                                <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest mb-2">
                                    Select University {currentPath.country && <span className="text-primary-500 bg-primary-50 px-2 py-0.5 rounded-full ml-1">{universitiesInCountry.length} Available</span>}
                                </label>
                                <select
                                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none transition-all cursor-pointer"
                                    value={currentPath.university || ''}
                                    onChange={(e) => navigateTo({ country: currentPath.country, university: e.target.value || null, type: null })}
                                    disabled={!currentPath.country}
                                >
                                    <option value="">Select a University...</option>
                                    {universitiesInCountry.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                                </select>
                            </div>
                        </div>
                    </div>
                )}

                {/* Search & Breadcrumbs Container */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-2 mb-6">
                    <div className="flex flex-col md:flex-row items-start md:items-center gap-2">
                        {/* Breadcrumbs Navigation */}
                        <nav className="w-full flex-1 flex items-center gap-1 px-2 sm:px-4 py-2 overflow-x-auto whitespace-nowrap">
                            {breadcrumbs.map((bc, idx) => (
                                <div key={idx} className="flex items-center gap-1 group">
                                    {idx > 0 && <FiChevronRight className="text-slate-300" size={14} />}
                                    <button
                                        onClick={() => navigateTo(bc.path)}
                                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-bold transition-all ${idx === breadcrumbs.length - 1
                                            ? "bg-primary-50 text-primary-700"
                                            : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                                            }`}
                                    >
                                        <bc.icon size={14} className={idx === breadcrumbs.length - 1 ? "text-primary-500" : "text-slate-400"} />
                                        {bc.label}
                                    </button>
                                </div>
                            ))}
                        </nav>

                        {/* Direct Search */}
                        <div className="w-full md:w-72 relative px-2 py-1">
                            <FiSearch className="absolute left-5 top-1/2 transform -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search in this folder..."
                                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all text-sm font-medium"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </div>
                </div>

                {/* Grid View for Folders */}
                {loading ? (
                    <div className="bg-white rounded-2xl p-16 text-center border border-slate-100 shadow-sm">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto"></div>
                        <p className="text-slate-500 mt-4 font-bold">Mounting Explorer...</p>
                    </div>
                ) : (
                    <div className="">
                        {/* University List Rendering */}
                        {isMultipleUniversityEnabled && !currentPath.university && !currentPath.type && (
                            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mb-6">
                                <div className="hidden md:block overflow-x-auto">
                                    <table className="w-full text-left text-sm min-w-[720px]">
                                    <thead className="bg-slate-50/50 border-b border-slate-200">
                                        <tr>
                                            <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-widest text-xs">Country</th>
                                            <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-widest text-xs">University Name</th>
                                            <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-widest text-xs text-center">Documents</th>
                                            <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-widest text-xs text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {Object.entries(viewData).map(([id, data]) => (
                                            <tr key={id} className="hover:bg-slate-50/50 transition-colors group cursor-pointer" onClick={() => navigateTo({ ...currentPath, university: id })}>
                                                <td className="px-6 py-4 font-black text-slate-800 uppercase text-xs tracking-wider">
                                                    {universityPrograms.find(u => (u._id || u.id) === id)?.country || 'N/A'}
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-3 font-bold text-slate-700">
                                                        <div className="p-2 bg-blue-50 text-blue-500 rounded-lg">
                                                            <FiBook size={16} />
                                                        </div>
                                                        <span className="truncate max-w-md">{data.name}</span>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 text-center">
                                                    <span className="bg-blue-50 text-blue-600 px-3 py-1 rounded-full text-xs font-black">{data.count}</span>
                                                </td>
                                                <td className="px-6 py-4 text-right">
                                                    <button className="text-slate-400 group-hover:text-primary-600 transition-colors">
                                                        <FiChevronRight size={20} />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                    </table>
                                </div>

                                <div className="md:hidden divide-y divide-slate-100">
                                    {Object.entries(viewData).map(([id, data]) => (
                                        <button
                                            key={id}
                                            onClick={() => navigateTo({ ...currentPath, university: id })}
                                            className="w-full text-left px-4 py-4 active:bg-slate-50"
                                        >
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="flex items-start gap-3 min-w-0">
                                                    <div className="p-2 bg-blue-50 text-blue-500 rounded-lg shrink-0">
                                                        <FiBook size={16} />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                                            {universityPrograms.find(u => (u._id || u.id) === id)?.country || 'N/A'}
                                                        </p>
                                                        <p className="text-sm font-bold text-slate-800 truncate">{data.name}</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className="bg-blue-50 text-blue-600 px-2.5 py-1 rounded-full text-[11px] font-black">
                                                        {data.count}
                                                    </span>
                                                    <FiChevronRight className="text-slate-400" size={16} />
                                                </div>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Folder Rendering for Document Types */}
                        {currentPath.university && !currentPath.type && (
                            viewMode === 'grid' ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                    {Object.entries(viewData).map(([id, data]) => {
                                        const label = id;
                                        const sublabel = `${data} Files`;
                                        const targetPath = { ...currentPath, type: id };
                                        const colorClass = "bg-amber-50 text-amber-500 hover:bg-amber-100 hover:border-amber-200";
                                        const iconColor = "text-amber-400";

                                        return (
                                            <button
                                                key={id}
                                                onClick={() => navigateTo(targetPath)}
                                                className="group bg-white p-5 rounded-[24px] border border-slate-200 shadow-sm hover:shadow-xl hover:translate-y-[-2px] transition-all text-left flex flex-col gap-4"
                                            >
                                                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all ${colorClass}`}>
                                                    <FiFolder size={32} strokeWidth={2.5} className={iconColor} />
                                                </div>
                                                <div className="space-y-1">
                                                    <h3 className="text-[15px] font-black text-slate-800 leading-tight truncate w-full" title={label}>{label}</h3>
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-slate-300 group-hover:bg-primary-400 transition-colors"></span>
                                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.1em]">{sublabel}</p>
                                                    </div>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100 overflow-hidden">
                                    {Object.entries(viewData).map(([id, data]) => {
                                        const label = id;
                                        const sublabel = `${data} Files`;
                                        const targetPath = { ...currentPath, type: id };
                                        const iconColor = "text-amber-400";

                                        return (
                                            <button
                                                key={id}
                                                onClick={() => navigateTo(targetPath)}
                                                className="w-full flex items-center gap-4 px-4 sm:px-6 py-4 hover:bg-slate-50 transition-all text-left group"
                                            >
                                                <FiFolder size={24} className={`${iconColor} group-hover:scale-110 transition-transform`} />
                                                <div className="flex-1">
                                                    <h3 className="text-sm font-black text-slate-700">{label}</h3>
                                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{sublabel}</p>
                                                </div>
                                                <FiChevronRight className="text-slate-300 group-hover:text-primary-400 transition-all" size={18} />
                                            </button>
                                        );
                                    })}
                                </div>
                            )
                        )}

                        {/* File Iteration Rendering */}
                        {currentPath.type && viewData.files && (
                            viewMode === 'grid' ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {viewData.files.map((doc, idx) => {
                                        const actualUrl = doc.fileUrl || doc.url;
                                        const fullUrl = getFullUrl(actualUrl);
                                        const fileType = getFileType(actualUrl);
                                        return (
                                            <div key={doc._id} className="relative group bg-slate-900 rounded-[24px] overflow-hidden shadow-md hover:shadow-2xl hover:-translate-y-1.5 transition-all duration-300 flex flex-col aspect-[4/3] border border-slate-200/50">
                                                
                                                {/* Make the entire card background clickable to View */}
                                                <button 
                                                    onClick={(e) => {
                                                        e.preventDefault();
                                                        if (fileType === 'link') {
                                                            window.open(fullUrl, '_blank');
                                                        } else {
                                                            setPreviewDoc(doc);
                                                            setIsPreviewOpen(true);
                                                        }
                                                    }}
                                                    className="absolute inset-0 z-0 w-full text-left cursor-pointer focus:outline-none"
                                                >
                                                    {fileType === 'image' && (
                                                        <img src={fullUrl} alt={doc.title} className="w-full h-full object-cover group-hover:scale-105 group-hover:opacity-90 transition-all duration-700 ease-out" />
                                                    )}
                                                    {fileType === 'video' && (
                                                        <div className="w-full h-full bg-slate-900 relative flex items-center justify-center">
                                                            <video src={fullUrl} className="w-full h-full object-cover opacity-60 group-hover:opacity-80 transition-opacity duration-500" preload="metadata" />
                                                            <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none group-hover:scale-110 transition-transform duration-300">
                                                                <FiPlayCircle size={48} className="text-white/80 drop-shadow-md" />
                                                            </div>
                                                            <div className="absolute inset-0 pointer-events-none shadow-[inset_0_-40px_40px_rgba(0,0,0,0.3)]"></div>
                                                        </div>
                                                    )}
                                                    {fileType === 'pdf' && (
                                                        <div className="relative flex flex-col items-center justify-center w-full h-full bg-gradient-to-br from-rose-50 to-red-50 group-hover:scale-105 transition-transform duration-500 ease-out">
                                                            <div className="p-5 bg-white backdrop-blur-md rounded-2xl shadow-sm border border-white mb-3">
                                                                <FiFileText size={48} className="text-rose-500" />
                                                            </div>
                                                        </div>
                                                    )}
                                                    {fileType === 'gdrive' && (
                                                        <div className="w-full h-full bg-slate-900 relative flex items-center justify-center overflow-hidden">
                                                            <iframe 
                                                                src={getGDriveEmbedUrl(doc.fileUrl || doc.url)} 
                                                                className="w-[105%] h-[105%] object-cover opacity-80 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" 
                                                                frameBorder="0" 
                                                                tabIndex="-1" 
                                                            />
                                                            <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none group-hover:scale-110 transition-transform duration-300">
                                                                <FiPlayCircle size={48} className="text-white/80 drop-shadow-md" />
                                                            </div>
                                                            <div className="absolute inset-0 pointer-events-none shadow-[inset_0_-40px_40px_rgba(0,0,0,0.3)]"></div>
                                                        </div>
                                                    )}
                                                    {fileType === 'link' && (
                                                        <div className="relative flex flex-col items-center justify-center w-full h-full bg-gradient-to-br from-blue-50 to-indigo-50 group-hover:scale-105 transition-transform duration-500 ease-out">
                                                            <div className="p-5 bg-white backdrop-blur-md rounded-2xl shadow-sm border border-white mb-3">
                                                                <FiLink size={48} className="text-blue-500" />
                                                            </div>
                                                        </div>
                                                    )}
                                                </button>

                                                {/* Gradient Overlay for Title visibility */}
                                                <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 via-black/40 to-transparent pointer-events-none z-10 transition-opacity duration-300"></div>

                                                {/* Title Overlay at bottom */}
                                                <div className="absolute inset-x-0 bottom-0 p-5 z-20 pointer-events-none">
                                                    <h3 className="text-[16px] font-bold !text-white line-clamp-2 leading-snug drop-shadow-lg">
                                                        {doc.title || doc.name}
                                                    </h3>
                                                </div>

                                                {/* Type Badge (Top Left) */}
                                                <div className="absolute top-4 left-4 px-3 py-1.5 rounded-lg bg-black/40 backdrop-blur-md border border-white/20 text-[10px] font-bold uppercase tracking-[0.1em] text-white z-20 flex items-center gap-2">
                                                    <span className={`w-2 h-2 rounded-full shadow-sm ${fileType === 'pdf' ? 'bg-rose-400' : fileType === 'image' ? 'bg-emerald-400' : fileType === 'video' ? 'bg-purple-400' : fileType === 'gdrive' ? 'bg-orange-400' : 'bg-blue-400'}`}></span>
                                                    {fileType === 'gdrive' ? 'video' : fileType}
                                                </div>

                                                {/* Three dots menu button (Top Right) */}
                                                <div className="absolute top-4 right-4 z-30">
                                                    <button 
                                                        className="p-2 bg-black/40 backdrop-blur-md rounded-xl hover:bg-black/60 text-white shadow-sm transition-all border border-white/20 hover:scale-105 active:scale-95"
                                                        onClick={(e) => { 
                                                            e.preventDefault();
                                                            e.stopPropagation(); 
                                                            setActiveDropdown(activeDropdown === doc._id ? null : doc._id); 
                                                        }}
                                                    >
                                                        <FiMoreVertical size={16} />
                                                    </button>

                                                    {/* Dropdown Menu */}
                                                    {activeDropdown === doc._id && (
                                                        <div className="absolute top-12 right-0 w-44 bg-white rounded-xl shadow-2xl border border-slate-100 py-2 z-40 transition-all origin-top-right animate-in fade-in zoom-in-95 duration-200">
                                                            <button 
                                                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); copyToClipboard(fullUrl); setActiveDropdown(null); }}
                                                                className="w-full text-left px-4 py-2.5 text-[14px] text-slate-700 font-bold hover:bg-slate-50 flex items-center gap-3 transition-colors"
                                                            >
                                                                <FiCopy size={16} className="text-primary-500" /> Copy Link
                                                            </button>
                                                            {fileType !== 'link' && (
                                                                <button 
                                                                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleDownload(doc.fileUrl || doc.url, doc.title || doc.name); setActiveDropdown(null); }}
                                                                    className="w-full text-left px-4 py-2.5 text-[14px] text-slate-700 font-bold hover:bg-slate-50 flex items-center gap-3 transition-colors border-t border-slate-100"
                                                                >
                                                                    <FiDownload size={16} className="text-slate-500" /> Download
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                                <div className="hidden md:block overflow-x-auto">
                                    <table className="w-full text-left text-sm min-w-[600px]">
                                    <thead className="bg-slate-50/50 border-b border-slate-200">
                                        <tr>
                                            <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-widest text-xs w-16 text-center">#</th>
                                            <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-widest text-xs">File Name</th>
                                            <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-widest text-xs text-center">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {viewData.files.map((doc, idx) => {
                                            const actualUrl = doc.fileUrl || doc.url;
                                            const fullUrl = getFullUrl(actualUrl);
                                            return (
                                                <tr key={doc._id} className="hover:bg-slate-50/50 transition-colors">
                                                    <td className="px-6 py-4 text-center font-bold text-slate-300">{idx + 1}</td>
                                                    <td className="px-6 py-4">
                                                        <div className="flex items-center gap-3 font-bold text-slate-700">
                                                            <div className="p-2 bg-indigo-50 text-indigo-500 rounded-lg">
                                                                <FiFileText size={16} />
                                                            </div>
                                                            <span className="truncate max-w-md">{doc.title || doc.name}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <div className="flex items-center justify-center gap-3">
                                                            <button
                                                                onClick={() => handleDownload(doc.fileUrl)}
                                                                className="p-2 bg-primary-50 text-primary-600 rounded-xl hover:bg-primary-600 hover:text-white transition-all shadow-sm"
                                                                title="Download"
                                                            >
                                                                <FiDownload size={14} />
                                                            </button>
                                                            <a
                                                                href={fullUrl}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="p-2 bg-slate-50 text-slate-600 rounded-xl hover:bg-slate-200 transition-all border border-slate-100"
                                                                title="View"
                                                            >
                                                                <FiEye size={14} />
                                                            </a>
                                                            <button
                                                                onClick={() => copyToClipboard(fullUrl)}
                                                                className="p-2 bg-slate-50 text-slate-600 rounded-xl hover:bg-slate-200 transition-all border border-slate-100"
                                                                title="Copy Link"
                                                            >
                                                                <FiCopy size={14} />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                    </table>
                                </div>

                                <div className="md:hidden divide-y divide-slate-100">
                                    {viewData.files.map((doc, idx) => {
                                        const actualUrl = doc.fileUrl || doc.url;
                                        const fullUrl = getFullUrl(actualUrl);
                                        return (
                                            <div key={doc._id} className="px-4 py-4">
                                                <div className="flex items-start gap-3">
                                                    <div className="p-2 bg-indigo-50 text-indigo-500 rounded-lg shrink-0">
                                                        <FiFileText size={16} />
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">#{idx + 1}</p>
                                                        <p className="text-sm font-bold text-slate-800 truncate">{doc.title || doc.name}</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2 mt-3">
                                                    <button
                                                        onClick={() => handleDownload(doc.fileUrl)}
                                                        className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 bg-primary-50 text-primary-600 rounded-lg border border-primary-100 text-xs font-bold"
                                                    >
                                                        <FiDownload size={13} /> Download
                                                    </button>
                                                    <a
                                                        href={fullUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="h-9 px-3 inline-flex items-center justify-center bg-slate-50 text-slate-600 rounded-lg border border-slate-200"
                                                        title="View"
                                                    >
                                                        <FiEye size={14} />
                                                    </a>
                                                    <button
                                                        onClick={() => copyToClipboard(fullUrl)}
                                                        className="h-9 px-3 inline-flex items-center justify-center bg-slate-50 text-slate-600 rounded-lg border border-slate-200"
                                                        title="Copy Link"
                                                    >
                                                        <FiCopy size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                            )
                        )}

                        {/* Empty Folder State */}
                        {Object.keys(viewData).length === 0 && (
                            <div className="bg-white rounded-3xl p-8 sm:p-20 text-center border border-dashed border-slate-300">
                                <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
                                    <FiFolder className="text-slate-300" size={40} />
                                </div>
                                <h3 className="text-xl font-black text-slate-800">This folder is empty</h3>
                                <p className="text-slate-500 mt-2 max-w-sm mx-auto font-medium">
                                    No documents or sub-folders match your current path or search criteria.
                                </p>
                                <button
                                    onClick={() => navigateTo({ country: null, university: null, type: null })}
                                    className="mt-8 px-6 py-2.5 bg-slate-800 text-white rounded-xl font-bold hover:bg-slate-700 transition-all"
                                >
                                    Go Back to Home
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Media Preview Modal */}
            <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
                <DialogContent className="max-w-[1000px] w-[95vw] bg-black border border-slate-800 p-0 overflow-hidden shadow-2xl [&>button]:text-white [&>button:hover]:bg-white/10 [&>button]:right-5 [&>button]:top-5 [&>button]:z-50 [&>button]:rounded-full [&>button]:p-2 [&>button]:bg-black/40">
                    <DialogHeader className="p-5 bg-gradient-to-b from-black/80 to-transparent absolute top-0 w-full z-40 flex flex-row items-center justify-between pointer-events-none">
                        <DialogTitle className="!text-white text-lg font-bold drop-shadow-md">
                            {previewDoc?.title || previewDoc?.name || 'Media Preview'}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="w-full flex items-center justify-center min-h-[50vh] max-h-[85vh] bg-slate-50 relative">
                        {previewDoc && getFileType(previewDoc.fileUrl || previewDoc.url) === 'image' && (
                            <img src={getFullUrl(previewDoc.fileUrl || previewDoc.url)} alt="Preview" className="w-full h-[80vh] object-contain rounded-lg" />
                        )}
                        {previewDoc && getFileType(previewDoc.fileUrl || previewDoc.url) === 'video' && (
                            <video src={getFullUrl(previewDoc.fileUrl || previewDoc.url)} controls autoPlay controlsList="nodownload" className="w-full h-[80vh] bg-black outline-none rounded-lg" />
                        )}
                        {previewDoc && getFileType(previewDoc.fileUrl || previewDoc.url) === 'pdf' && (
                            <iframe 
                                src={getFullUrl(previewDoc.fileUrl || previewDoc.url)} 
                                className="w-full h-[85vh] border-none bg-white rounded-lg" 
                                title="PDF Preview"
                            />
                        )}
                        {previewDoc && getFileType(previewDoc.fileUrl || previewDoc.url) === 'gdrive' && (
                            <iframe 
                                src={getGDriveEmbedUrl(previewDoc.fileUrl || previewDoc.url)} 
                                className="w-full h-[80vh] border-none rounded-lg shadow-sm bg-white" 
                                allow="autoplay; fullscreen" 
                                allowFullScreen
                            ></iframe>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default AgentBrochures;
