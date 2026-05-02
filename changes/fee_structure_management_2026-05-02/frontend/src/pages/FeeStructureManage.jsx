import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { 
    FileText, Plus, Download, Archive, Clock, ChevronDown, ChevronUp, ChevronLeft, ChevronRight,
    Shield, Users, AlertCircle, CheckCircle, Upload, X, Trash2, 
    ArrowLeft, Copy, Share2, UserPlus, Globe, BookOpen, Image, Play, Eye, Phone, Search, GraduationCap, Loader2,
    Video, Link2
} from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import PageHeader from '../components/layout/PageHeader';
import apiClient from '../services/apiClient';
import { useToast } from '../components/ui/toast';

const FeeStructureManage = () => {
    const { universityId } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const { success, error } = useToast();
    
    const [universityInfo, setUniversityInfo] = useState({
        name: location.state?.universityName || '',
        country: location.state?.universityCountry || '',
        assigned_counsellors: [],
        assigned_agents: []
    });
    
    const [activeTab, setActiveTab] = useState('fees');
    const [loading, setLoading] = useState(true);
    
    // Data States
    const [fees, setFees] = useState([]);
    const [documents, setDocuments] = useState([]);
    const [media, setMedia] = useState([]);
    
    // Modal States
    const [modal, setModal] = useState({ type: null, data: null }); // 'fee', 'doc', 'media', 'assign-c', 'assign-a'
    const [isSaving, setIsSaving] = useState(false);
    
    // Team Lists
    const [allCounsellors, setAllCounsellors] = useState([]);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [uniRes, feesRes, docsRes, mediaRes] = await Promise.all([
                apiClient.get(`/fee-structures/universities/${universityId}`),
                apiClient.get(`/fee-structures/university/${universityId}`),
                apiClient.get(`/fee-structures/university/${universityId}/documents`),
                apiClient.get(`/fee-structures/university/${universityId}/media`)
            ]);
            
            setUniversityInfo(uniRes.data?.data || {});
            setFees(feesRes.data?.data || []);
            setDocuments(docsRes.data?.data || []);
            setMedia(mediaRes.data?.data || []);
        } catch (err) {
            error('Failed to sync data');
        } finally {
            setLoading(false);
        }
    }, [universityId]);

    useEffect(() => {
        fetchData();
        apiClient.get('/counsellors').then(res => setAllCounsellors(res.data?.data || [])).catch(() => {});
    }, [fetchData]);

    const handleFileUpload = async (type, payload) => {
        setIsSaving(true);
        try {
            const formData = new FormData();
            Object.entries(payload).forEach(([k, v]) => formData.append(k, v));
            
            // Add university metadata required by the backend
            if (type === 'fee') {
                formData.append('universityName', universityInfo.name);
                formData.append('universityCountry', universityInfo.country);
            }
            
            let endpoint = '';
            if (type === 'fee') endpoint = `/fee-structures/university/${universityId}`;
            if (type === 'doc') endpoint = `/fee-structures/university/${universityId}/documents`;
            if (type === 'media') endpoint = `/fee-structures/university/${universityId}/media`;

            await apiClient.post(endpoint, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            success('Uploaded successfully');
            setModal({ type: null, data: null });
            fetchData();
        } catch (err) {
            error(err.response?.data?.message || 'Upload failed');
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (type, id) => {
        if (!window.confirm('Delete this item?')) return;
        try {
            let endpoint = '';
            if (type === 'fee') endpoint = `/fee-structures/${id}`;
            if (type === 'doc') endpoint = `/fee-structures/documents/${id}`;
            if (type === 'media') endpoint = `/fee-structures/media/${id}`;

            await apiClient.delete(endpoint);
            success('Deleted');
            fetchData();
        } catch (err) {
            error('Delete failed');
        }
    };

    const handleAssign = async (type, ids) => {
        setIsSaving(true);
        try {
            const endpoint = type === 'c' 
                ? `/fee-structures/universities/${universityId}/assign` 
                : `/fee-structures/universities/${universityId}/assign-agents`;
            const payload = type === 'c' ? { counsellorIds: ids } : { agentIds: ids };
            
            await apiClient.post(endpoint, payload);
            success('Team updated');
            setModal({ type: null, data: null });
            fetchData();
        } catch (err) {
            error('Assignment failed');
        } finally {
            setIsSaving(false);
        }
    };

    const formatSize = (bytes) => {
        if (!bytes) return '0 KB';
        const k = 1024;
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + ['B', 'KB', 'MB', 'GB'][i];
    };

    const copyLink = async (url, message = 'Link copied') => {
        if (!url) return;

        try {
            if (navigator.share) {
                await navigator.share({ url });
                success('Link shared');
                return;
            }
            await navigator.clipboard.writeText(url);
            success(message);
        } catch (err) {
            // Share dialog cancel shouldn't trigger an error toast
            if (err?.name === 'AbortError') return;
            error('Unable to share link');
        }
    };

    const documentGroups = useMemo(() => {
        const groups = documents.reduce((acc, item) => {
            const label = item.doc_label?.trim() || 'Untitled Document';
            if (!acc[label]) acc[label] = [];
            acc[label].push(item);
            return acc;
        }, {});

        return Object.entries(groups)
            .map(([label, items]) => ({
                label,
                items: items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
            }))
            .sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label));
    }, [documents]);

    return (
        <div className="p-4 sm:p-6 max-w-[1400px] mx-auto space-y-6 pb-20">
            {/* Standard CRM Breadcrumb Header */}
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Fee Structures', link: '/fee-structures' },
                    { label: 'Manage University' },
                ]}
            />

            {/* Separate University Info Section with Add Button (Matching Screenshot Layout) */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white rounded-3xl p-6 border border-gray-100 shadow-sm">
                <div className="flex items-start gap-5">
                    <div className="w-16 h-16 bg-primary-50 text-primary-600 rounded-2xl flex items-center justify-center shadow-inner">
                        <Globe size={32} />
                    </div>
                    <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-3">
                            <h1 className="text-2xl font-black text-gray-900 tracking-tight">{universityInfo.name}</h1>
                        </div>
                        <div className="flex items-center gap-6 mt-2 text-gray-400">
                            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest">
                                <Globe size={14} className="text-primary-400" /> {universityInfo.country}
                            </div>
                            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest">
                                <Clock size={14} className="text-primary-400" /> Intake 2026-27
                            </div>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-3 self-end md:self-center">
                    <button 
                        onClick={() => setModal({ type: 'upload-fee', data: { type: 'b2c' } })}
                        className="flex items-center justify-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest transition-all shadow-lg shadow-primary-600/20 active:scale-[0.98] cursor-pointer"
                    >
                        <Plus size={18} /> Add Fee Structure
                    </button>
                    <button 
                        onClick={() => navigate('/fee-structures')}
                        className="p-3 hover:bg-gray-100 rounded-2xl transition-colors text-gray-400 cursor-pointer border border-gray-50"
                    >
                        <X size={20} />
                    </button>
                </div>
            </div>

            {/* Navigation Tabs (Refined Style) */}
            <div className="flex items-center gap-1 border-b border-gray-100 px-2 overflow-x-auto no-scrollbar">
                <button 
                    onClick={() => setActiveTab('fees')}
                    className={`flex items-center gap-2 px-6 py-4 text-[10px] font-black uppercase tracking-widest border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                        activeTab === 'fees' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-400 hover:text-gray-600'
                    }`}
                >
                    <FileText size={16} /> Fee Assets
                </button>
                <button 
                    onClick={() => setActiveTab('documents')}
                    className={`flex items-center gap-2 px-6 py-4 text-[10px] font-black uppercase tracking-widest border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                        activeTab === 'documents' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-400 hover:text-gray-600'
                    }`}
                >
                    <BookOpen size={16} /> Documents
                </button>
                <button 
                    onClick={() => setActiveTab('media')}
                    className={`flex items-center gap-2 px-6 py-4 text-[10px] font-black uppercase tracking-widest border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                        activeTab === 'media' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-400 hover:text-gray-600'
                    }`}
                >
                    <Image size={16} /> Media
                </button>


            </div>

            <div className="pt-2">
                {/* Tab Content */}
                <div className="animate-in fade-in duration-500">
                    {activeTab === 'fees' && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            <FeePanel 
                                title="B2C Fee Structure" 
                                type="b2c" 
                                data={fees.filter(f => f.type === 'b2c')}
                                team={universityInfo.assigned_counsellors}
                                onUpload={() => setModal({ type: 'upload-fee', data: { type: 'b2c' } })}
                                onDelete={(id) => handleDelete('fee', id)}
                                onCopy={copyLink}
                                formatSize={formatSize}
                                onAssign={() => setModal({ type: 'assign-c', data: universityInfo.assigned_counsellors.map(c => c._id) })}
                            />
                            <FeePanel 
                                title="B2B Fee Structure" 
                                type="b2b" 
                                data={fees.filter(f => f.type === 'b2b')}
                                team={universityInfo.assigned_agents}
                                onUpload={() => setModal({ type: 'upload-fee', data: { type: 'b2b' } })}
                                onDelete={(id) => handleDelete('fee', id)}
                                onCopy={copyLink}
                                formatSize={formatSize}
                                onAssign={() => setModal({ type: 'assign-a', data: universityInfo.assigned_agents.map(a => a._id) })}
                            />
                        </div>
                    )}
                    {activeTab === 'documents' && (
                        <div className="space-y-6">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-black text-gray-400 uppercase tracking-widest px-2">Managed Documents</h3>
                                <button 
                                    onClick={() => setModal({ type: 'upload-doc', data: null })}
                                    className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-5 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-lg shadow-primary-600/20 transition-all"
                                >
                                    <Plus size={16} /> Upload Document
                                </button>
                            </div>
                            {documentGroups.length > 0 ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {documentGroups.map(group => (
                                        <DocGroup 
                                            key={group.label}
                                            label={group.label}
                                            items={group.items}
                                            onDelete={(id) => handleDelete('doc', id)}
                                            onShare={(url) => copyLink(url, 'Share link copied')}
                                            formatSize={formatSize}
                                        />
                                    ))}
                                </div>
                            ) : (
                                <div className="bg-white border border-gray-100 rounded-3xl p-10 shadow-sm text-center">
                                    <p className="text-sm font-black text-gray-700">No documents uploaded yet</p>
                                    <p className="text-xs text-gray-400 mt-2">Upload a document with a label and it will appear here.</p>
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === 'media' && (
                        <div className="space-y-6">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-black text-gray-400 uppercase tracking-widest px-2">Media</h3>
                                <button 
                                    onClick={() => setModal({ type: 'upload-media', data: null })}
                                    className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-5 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-lg shadow-primary-600/20 transition-all"
                                >
                                    <Plus size={16} /> Upload Media
                                </button>
                            </div>
                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
                                {media.map(item => (
                                    <MediaCard 
                                        key={item._id} 
                                        item={item} 
                                        onDelete={(id) => handleDelete('media', id)}
                                        onShare={(url) => copyLink(url, 'Share link copied')}
                                    />
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <UploadModal 
                open={modal.type?.startsWith('upload')} 
                type={modal.type?.split('-')[1]} 
                onClose={() => setModal({ type: null, data: null })}
                onSave={handleFileUpload}
                isSaving={isSaving}
                preData={modal.data}
            />

            <AssignModal 
                open={modal.type?.startsWith('assign')}
                mode={modal.type === 'assign-c' ? 'counsellor' : 'agent'}
                list={modal.type === 'assign-c' ? allCounsellors : []}
                selectedIds={modal.data || []}
                onClose={() => setModal({ type: null, data: null })}
                onSave={(ids) => handleAssign(modal.type === 'assign-c' ? 'c' : 'a', ids)}
                isSaving={isSaving}
            />
        </div>
    );
};

const TabButton = ({ active, onClick, icon: Icon, label }) => (
    <button 
        onClick={onClick}
        className={`flex items-center gap-2 px-5 py-2.5 text-[10px] font-black uppercase tracking-[0.1em] transition-all rounded-xl cursor-pointer ${
            active ? 'bg-white text-primary-600 shadow-sm' : 'text-gray-400 hover:text-gray-600'
        }`}
    >
        <Icon size={14} /> {label}
    </button>
);

const FeePanel = ({ title, type, data, team, onUpload, onDelete, onCopy, formatSize, onAssign }) => {
    const current = data.find(f => f.is_current);
    const archives = data.filter(f => !f.is_current);
    const [showArchived, setShowArchived] = useState(false);
    const [teamPage, setTeamPage] = useState(1);
    const [teamPageSize, setTeamPageSize] = useState(25);
    const color = type === 'b2c' ? 'blue' : 'emerald';

    const totalTeamPages = Math.ceil(team.length / teamPageSize);
    const pagedTeam = team.slice((teamPage - 1) * teamPageSize, teamPage * teamPageSize);

    return (
        <div className="bg-white border border-gray-100 rounded-3xl p-6 shadow-sm flex flex-col gap-6">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <div className={`w-10 h-10 rounded-xl bg-${color}-50 text-${color}-600 flex items-center justify-center`}>
                        {type === 'b2c' ? <Users size={20} /> : <Shield size={20} />}
                    </div>
                    <div>
                        <h3 className="text-sm font-black text-gray-900 tracking-tight">{title}</h3>
                        <span className={`inline-block mt-0.5 px-2 py-0.5 bg-${color}-50 text-${color}-600 text-[10px] font-black rounded-md uppercase`}>
                            {type.toUpperCase()}
                        </span>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <button 
                        onClick={() => current && onCopy(current.file_url)}
                        className="flex items-center gap-1.5 px-3 py-1.5 border border-gray-100 rounded-lg text-[10px] font-black text-gray-400 hover:bg-gray-50 uppercase tracking-tighter cursor-pointer"
                    >
                        <Copy size={12} /> Copy Link
                    </button>
                    <button 
                        onClick={onUpload}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-50 border border-gray-100 rounded-lg text-[10px] font-black text-gray-600 hover:bg-gray-100 uppercase tracking-tighter cursor-pointer"
                    >
                        <Plus size={14} /> Upload Version
                    </button>
                </div>
            </div>

            {current ? (
                <div className="p-4 bg-gray-50 border border-gray-100 rounded-2xl flex items-center justify-between group">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 bg-white border border-gray-100 rounded-xl flex items-center justify-center text-gray-400">
                            <FileText size={18} />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <p className="text-xs font-black text-gray-900 truncate">{current.version}</p>
                                <span className="px-1.5 py-0.5 bg-blue-100 text-blue-600 text-[9px] font-black rounded uppercase">Current</span>
                            </div>
                            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-tight mt-0.5">
                                <Clock size={10} className="inline mr-1" /> 
                                {new Date(current.createdAt).toLocaleDateString()} • {formatSize(current.file_size)}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <a href={current.file_url} target="_blank" rel="noreferrer" className="p-2 hover:bg-white rounded-lg text-gray-400 hover:text-primary-600 transition-colors border border-transparent hover:border-gray-100 shadow-sm cursor-pointer">
                            <Download size={14} />
                        </a>
                        <button className="p-2 hover:bg-white rounded-lg text-gray-400 hover:text-emerald-600 transition-colors border border-transparent hover:border-gray-100 shadow-sm cursor-pointer">
                            <Share2 size={14} />
                        </button>
                        <button onClick={() => onDelete(current._id)} className="p-2 hover:bg-white rounded-lg text-gray-400 hover:text-red-600 transition-colors border border-transparent hover:border-gray-100 shadow-sm cursor-pointer">
                            <Trash2 size={14} />
                        </button>
                    </div>
                </div>
            ) : (
                <div className="py-8 text-center border-2 border-dashed border-gray-50 rounded-2xl">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">No Active Version</p>
                </div>
            )}

            <div className="space-y-4">
                {archives.length > 0 && (
                    <div>
                        <button 
                            onClick={() => setShowArchived(!showArchived)}
                            className="flex items-center gap-1.5 text-[10px] font-black text-gray-400 hover:text-gray-600 uppercase tracking-widest cursor-pointer"
                        >
                            <Archive size={12} /> {archives.length} archived version {showArchived ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        </button>
                        {showArchived && (
                            <div className="mt-3 space-y-2 animate-in slide-in-from-top-2">
                                {archives.map(a => (
                                    <div key={a._id} className="flex items-center justify-between p-3 bg-white border border-gray-50 rounded-xl">
                                        <p className="text-[10px] font-bold text-gray-500">{a.version}</p>
                                        <div className="flex items-center gap-2">
                                            <a href={a.file_url} target="_blank" rel="noreferrer" className="text-gray-400 hover:text-primary-600 cursor-pointer"><Download size={12} /></a>
                                            <button onClick={() => onDelete(a._id)} className="text-gray-400 hover:text-red-600 cursor-pointer"><Trash2 size={12} /></button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                <div className="border-t border-gray-100 pt-4 space-y-3">
                    {/* Section header */}
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Users size={14} className="text-gray-400" />
                            <span className="text-[11px] font-black text-gray-500 uppercase tracking-widest">
                                Assigned {type === 'b2c' ? 'Counsellors' : 'Agents'}
                            </span>
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${color === 'blue' ? 'bg-blue-50 text-blue-600' : 'bg-emerald-50 text-emerald-600'}`}>
                                {team.length}
                            </span>
                        </div>
                        <button
                            onClick={onAssign}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                color === 'blue'
                                    ? 'border-blue-200 text-blue-600 bg-blue-50 hover:bg-blue-100'
                                    : 'border-emerald-200 text-emerald-600 bg-emerald-50 hover:bg-emerald-100'
                            }`}
                        >
                            <UserPlus size={13} />
                            {team.length === 0 ? `Assign ${type === 'b2c' ? 'Counsellor' : 'Agent'}` : 'Manage'}
                        </button>
                    </div>

                    {/* Members list */}
                    {team.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-5 rounded-2xl border-2 border-dashed border-gray-100 text-center">
                            <UserPlus size={18} className="text-gray-300 mb-1.5" />
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">
                                No {type === 'b2c' ? 'counsellors' : 'agents'} assigned yet
                            </p>
                            <p className="text-[10px] text-gray-300 mt-0.5">Click Assign to add members</p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {pagedTeam.map(tm => {
                                const displayName = tm.fullName || [tm.firstName, tm.lastName].filter(Boolean).join(' ') || tm.name || '—';
                                const initial = displayName.charAt(0).toUpperCase();
                                return (
                                    <div key={tm._id} className="flex items-center gap-3 px-3 py-2.5 bg-gray-50 rounded-xl border border-gray-100">
                                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-black text-white shrink-0 ${color === 'blue' ? 'bg-blue-500' : 'bg-emerald-500'}`}>
                                            {initial}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-bold text-gray-800 truncate">{displayName}</p>
                                            {tm.email && <p className="text-[10px] text-gray-400 truncate">{tm.email}</p>}
                                        </div>
                                    </div>
                                );
                            })}

                            {/* Pagination bar */}
                            <div className="flex items-center justify-between pt-3 border-t border-gray-100 gap-2 flex-wrap">
                                {/* Per page dropdown */}
                                <div className="flex items-center gap-1.5">
                                    <span className="text-[10px] text-gray-400 font-bold">Show</span>
                                    <select
                                        value={teamPageSize}
                                        onChange={e => { setTeamPageSize(Number(e.target.value)); setTeamPage(1); }}
                                        className="text-[10px] font-bold text-gray-600 border border-gray-200 rounded-lg px-2 py-1 bg-white outline-none cursor-pointer"
                                    >
                                        <option value={25}>25</option>
                                        <option value={50}>50</option>
                                        <option value={100}>100</option>
                                    </select>
                                    <span className="text-[10px] text-gray-400 font-bold">of {team.length}</span>
                                </div>

                                {/* Page numbers */}
                                {totalTeamPages > 1 && (
                                    <div className="flex items-center gap-1">
                                        <button
                                            onClick={() => setTeamPage(p => Math.max(1, p - 1))}
                                            disabled={teamPage === 1}
                                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-gray-200 text-gray-400 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                        >
                                            <ChevronLeft size={12} />
                                        </button>

                                        {Array.from({ length: totalTeamPages }, (_, i) => i + 1)
                                            .filter(p => p === 1 || p === totalTeamPages || Math.abs(p - teamPage) <= 1)
                                            .reduce((acc, p, idx, arr) => {
                                                if (idx > 0 && p - arr[idx - 1] > 1) acc.push('...');
                                                acc.push(p);
                                                return acc;
                                            }, [])
                                            .map((p, idx) =>
                                                p === '...' ? (
                                                    <span key={`ellipsis-${idx}`} className="text-[10px] text-gray-400 px-1">…</span>
                                                ) : (
                                                    <button
                                                        key={p}
                                                        onClick={() => setTeamPage(p)}
                                                        className={`w-7 h-7 flex items-center justify-center rounded-lg text-[10px] font-black transition-colors cursor-pointer ${
                                                            teamPage === p
                                                                ? color === 'blue' ? 'bg-blue-600 text-white' : 'bg-emerald-600 text-white'
                                                                : 'border border-gray-200 text-gray-500 hover:bg-gray-50'
                                                        }`}
                                                    >
                                                        {p}
                                                    </button>
                                                )
                                            )
                                        }

                                        <button
                                            onClick={() => setTeamPage(p => Math.min(totalTeamPages, p + 1))}
                                            disabled={teamPage === totalTeamPages}
                                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-gray-200 text-gray-400 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                        >
                                            <ChevronRight size={12} />
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

const DocGroup = ({ label, items, onDelete, onShare, formatSize }) => (
    <div className="bg-white border border-gray-100 rounded-3xl p-6 shadow-sm hover:shadow-lg transition-all space-y-5 h-full flex flex-col">
        {/* Card Header */}
        <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-primary-50 rounded-2xl flex items-center justify-center shadow-inner shrink-0">
                <FileText size={26} className="text-primary-500" />
            </div>
            <div>
                <h4 className="text-sm font-black text-gray-900 tracking-tight leading-tight">{label}</h4>
                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-0.5">{items.length} {items.length === 1 ? 'File' : 'Files'}</p>
            </div>
        </div>

        {/* File Rows */}
        <div className="flex-1 space-y-2.5">
            {items.map(item => (
                <div key={item._id} className="p-3.5 bg-gray-50 border border-gray-100 rounded-2xl flex items-center justify-between gap-3">
                    {/* File info */}
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 bg-white border border-gray-100 rounded-xl flex items-center justify-center shrink-0">
                            <FileText size={15} className="text-gray-400" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs font-bold text-gray-800 truncate">{item.doc_label}</p>
                            <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-tight mt-0.5">{formatSize(item.file_size)} · {item.visibility.toUpperCase()}</p>
                        </div>
                    </div>

                    {/* Action buttons — always visible */}
                    <div className="flex items-center gap-1.5 shrink-0">
                        <a
                            href={item.file_url}
                            target="_blank"
                            rel="noreferrer"
                            title="Download"
                            className="w-8 h-8 flex items-center justify-center rounded-xl bg-white border border-gray-100 text-gray-400 hover:text-primary-600 hover:border-primary-200 transition-colors shadow-sm"
                        >
                            <Download size={14} />
                        </a>
                        <button
                            onClick={() => onShare(item.file_url)}
                            title="Copy share link"
                            className="w-8 h-8 flex items-center justify-center rounded-xl bg-white border border-gray-100 text-gray-400 hover:text-emerald-600 hover:border-emerald-200 transition-colors shadow-sm"
                        >
                            <Share2 size={14} />
                        </button>
                        <button
                            onClick={() => onDelete(item._id)}
                            title="Delete"
                            className="w-8 h-8 flex items-center justify-center rounded-xl bg-white border border-gray-100 text-gray-400 hover:text-red-500 hover:border-red-200 transition-colors shadow-sm"
                        >
                            <Trash2 size={14} />
                        </button>
                    </div>
                </div>
            ))}
        </div>
    </div>
);

const MediaCard = ({ item, onDelete, onShare }) => (
    <div className="group relative aspect-square bg-gray-50 rounded-[2rem] overflow-hidden border border-gray-100 hover:border-primary-200 transition-all shadow-sm hover:shadow-lg shadow-gray-100">
        {item.media_type === 'image' ? (
            <img src={item.file_url} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" alt={item.title} />
        ) : (
            <div className="w-full h-full flex items-center justify-center bg-gray-900">
                <Play className="text-white opacity-50" size={32} />
            </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />

        <div className="absolute inset-x-0 bottom-0 p-3">
            <p className="text-white text-[10px] font-black uppercase tracking-widest text-center truncate px-2 mb-2">{item.title}</p>
            <div className="bg-white/95 backdrop-blur rounded-2xl border border-white/70 shadow-md p-1.5 flex items-center justify-center gap-1.5">
                <button
                    onClick={() => onShare(item.file_url)}
                    title="Share"
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-emerald-600 hover:bg-emerald-50 transition-colors"
                >
                    <Share2 size={15} />
                </button>
                <a
                    href={item.file_url}
                    target="_blank"
                    rel="noreferrer"
                    title="Download"
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-primary-600 hover:bg-primary-50 transition-colors"
                >
                    <Download size={15} />
                </a>
                <button
                    onClick={() => onDelete(item._id)}
                    title="Delete"
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-red-500 hover:bg-red-50 transition-colors"
                >
                    <Trash2 size={15} />
                </button>
            </div>
        </div>
    </div>
);

const UploadModal = ({ open, type, onClose, onSave, isSaving, preData }) => {
    const [payload, setPayload] = useState({});
    const [mediaTab, setMediaTab] = useState('image');
    const [videoMode, setVideoMode] = useState('file');
    const fileInputRef = React.useRef(null);

    useEffect(() => {
        if (open) {
            setMediaTab('image');
            setVideoMode('file');
            setPayload(
                type === 'fee'
                    ? { type: preData?.type, version: '' }
                    : type === 'doc'
                    ? { docLabel: '', visibility: 'all' }
                    : { mediaType: 'image', title: '' }
            );
        }
    }, [open, type, preData]);

    if (!open) return null;

    const handleFileSelect = (e) => {
        const file = e.target.files[0];
        if (file) setPayload(prev => ({ ...prev, file }));
    };

    const switchMediaTab = (tab) => {
        setMediaTab(tab);
        setVideoMode('file');
        if (fileInputRef.current) fileInputRef.current.value = '';
        setPayload({ mediaType: tab, title: payload.title || '' });
    };

    const isUploadDisabled =
        isSaving ||
        (type === 'fee' && !payload.file) ||
        (type === 'doc' && (!payload.file || !payload.docLabel?.trim())) ||
        (type === 'media' && (
            !payload.title?.trim() ||
            (mediaTab === 'image' && !payload.file) ||
            (mediaTab === 'video' && videoMode === 'file' && !payload.file) ||
            (mediaTab === 'video' && videoMode === 'url' && !payload.videoUrl?.trim())
        ));

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="bg-white rounded-3xl sm:max-w-lg p-0 overflow-hidden border border-gray-100 shadow-xl">
                {/* Header */}
                <div className="px-6 py-4 flex items-center justify-between border-b border-gray-100">
                    <h2 className="text-base font-bold text-gray-900">
                        {type === 'fee'
                            ? `Upload ${payload.type?.toUpperCase()} Fee Structure`
                            : type === 'doc'
                            ? 'Upload Document'
                            : 'Upload Media'}
                    </h2>
                    <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-full transition-colors text-gray-400">
                        <X size={20} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 space-y-5">
                    {/* Fee: version name */}
                    {type === 'fee' && (
                        <div className="space-y-2">
                            <label className="text-sm font-semibold text-gray-700">Version Name</label>
                            <input
                                type="text"
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:border-primary-500 outline-none transition-all placeholder:text-gray-400"
                                placeholder="e.g. Jan 2026 Update"
                                value={payload.version || ''}
                                onChange={e => setPayload({ ...payload, version: e.target.value })}
                            />
                        </div>
                    )}

                    {/* Doc: label */}
                    {type === 'doc' && (
                        <div className="space-y-2">
                            <label className="text-sm font-semibold text-gray-700">Document Label *</label>
                            <input
                                type="text"
                                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm outline-none focus:border-primary-500 transition-all placeholder:text-gray-400"
                                placeholder="e.g. Scholarship Policy, 2026 Checklist"
                                value={payload.docLabel || ''}
                                onChange={e => setPayload({ ...payload, docLabel: e.target.value })}
                            />
                        </div>
                    )}

                    {/* Fee / Doc: generic file upload */}
                    {(type === 'fee' || type === 'doc') && (
                        <div className="space-y-2">
                            <label className="text-sm font-semibold text-gray-700">
                                {type === 'fee' ? 'PDF File *' : 'Select File *'}
                            </label>
                            <div
                                onClick={() => fileInputRef.current?.click()}
                                className={`border-2 border-dashed rounded-2xl p-8 transition-all cursor-pointer flex flex-col items-center justify-center gap-2 ${
                                    payload.file ? 'border-emerald-200 bg-emerald-50/30' : 'border-gray-200 bg-gray-50/50 hover:bg-gray-100'
                                }`}
                            >
                                <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileSelect} accept={type === 'fee' ? '.pdf' : '*'} />
                                <Upload size={24} className={payload.file ? 'text-emerald-500' : 'text-gray-400'} />
                                <div className="text-center">
                                    <p className="text-sm font-bold text-gray-700">
                                        {payload.file ? payload.file.name : `Upload ${type === 'fee' ? 'Fee PDF' : 'File'}`}
                                    </p>
                                    <p className="text-xs text-gray-400 mt-0.5">Drag & drop or click to browse · Max 50MB</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Media: Photo / Video tabbed upload */}
                    {type === 'media' && (
                        <div className="space-y-5">
                            {/* Photo / Video tab switcher */}
                            <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-gray-100 rounded-2xl">
                                <button
                                    type="button"
                                    onClick={() => switchMediaTab('image')}
                                    className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition-all ${
                                        mediaTab === 'image' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-600'
                                    }`}
                                >
                                    <Image size={15} /> Photo
                                </button>
                                <button
                                    type="button"
                                    onClick={() => switchMediaTab('video')}
                                    className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition-all ${
                                        mediaTab === 'video' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-600'
                                    }`}
                                >
                                    <Video size={15} /> Video
                                </button>
                            </div>

                            {/* Title */}
                            <div className="space-y-2">
                                <label className="text-sm font-semibold text-gray-700">Title *</label>
                                <input
                                    type="text"
                                    className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm outline-none focus:border-primary-500 transition-all placeholder:text-gray-400"
                                    placeholder={mediaTab === 'image' ? 'e.g. Campus Main Building' : 'e.g. Campus Tour 2026'}
                                    value={payload.title || ''}
                                    onChange={e => setPayload({ ...payload, title: e.target.value })}
                                />
                            </div>

                            {/* Photo upload */}
                            {mediaTab === 'image' && (
                                <div className="space-y-2">
                                    <label className="text-sm font-semibold text-gray-700">Photo *</label>
                                    <div
                                        onClick={() => fileInputRef.current?.click()}
                                        className={`border-2 border-dashed rounded-2xl p-8 cursor-pointer flex flex-col items-center justify-center gap-2 transition-all ${
                                            payload.file ? 'border-emerald-200 bg-emerald-50/30' : 'border-gray-200 bg-gray-50 hover:bg-gray-100'
                                        }`}
                                    >
                                        <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileSelect} accept="image/*" />
                                        <Upload size={24} className={payload.file ? 'text-emerald-500' : 'text-gray-400'} />
                                        <div className="text-center">
                                            <p className="text-sm font-bold text-gray-700">{payload.file ? payload.file.name : 'Upload Photo'}</p>
                                            <p className="text-xs text-gray-400 mt-0.5">JPG, PNG, WEBP · Max 10MB</p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Video: file or URL toggle */}
                            {mediaTab === 'video' && (
                                <div className="space-y-3">
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setVideoMode('file');
                                                if (fileInputRef.current) fileInputRef.current.value = '';
                                                setPayload(p => { const { videoUrl, ...rest } = p; return { ...rest }; });
                                            }}
                                            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                                                videoMode === 'file' ? 'bg-primary-50 border-primary-300 text-primary-700' : 'bg-gray-50 border-gray-200 text-gray-500 hover:border-gray-300'
                                            }`}
                                        >
                                            <Upload size={12} /> Upload File
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setVideoMode('url');
                                                if (fileInputRef.current) fileInputRef.current.value = '';
                                                setPayload(p => { const { file, ...rest } = p; return { ...rest, videoUrl: '' }; });
                                            }}
                                            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                                                videoMode === 'url' ? 'bg-primary-50 border-primary-300 text-primary-700' : 'bg-gray-50 border-gray-200 text-gray-500 hover:border-gray-300'
                                            }`}
                                        >
                                            <Link2 size={12} /> Paste URL
                                        </button>
                                    </div>

                                    {videoMode === 'file' ? (
                                        <div
                                            onClick={() => fileInputRef.current?.click()}
                                            className={`border-2 border-dashed rounded-2xl p-8 cursor-pointer flex flex-col items-center justify-center gap-2 transition-all ${
                                                payload.file ? 'border-emerald-200 bg-emerald-50/30' : 'border-gray-200 bg-gray-50 hover:bg-gray-100'
                                            }`}
                                        >
                                            <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileSelect} accept="video/*" />
                                            <Video size={24} className={payload.file ? 'text-emerald-500' : 'text-gray-400'} />
                                            <div className="text-center">
                                                <p className="text-sm font-bold text-gray-700">{payload.file ? payload.file.name : 'Upload Video'}</p>
                                                <p className="text-xs text-gray-400 mt-0.5">MP4, MOV, WEBM · Max 100MB</p>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-1.5">
                                            <label className="text-sm font-semibold text-gray-700">Video URL *</label>
                                            <div className="flex items-center gap-2 px-4 py-3 border border-gray-200 rounded-xl focus-within:border-primary-500 transition-all bg-white">
                                                <Link2 size={16} className="text-gray-400 shrink-0" />
                                                <input
                                                    type="url"
                                                    className="flex-1 text-sm outline-none placeholder:text-gray-400 bg-transparent"
                                                    placeholder="https://youtube.com/... or direct .mp4 link"
                                                    value={payload.videoUrl || ''}
                                                    onChange={e => setPayload({ ...payload, videoUrl: e.target.value })}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {type === 'fee' && (
                        <div className="flex items-center gap-3 p-4 bg-orange-50/50 rounded-xl border border-orange-100">
                            <AlertCircle size={16} className="text-orange-500 shrink-0" />
                            <p className="text-xs text-orange-700 font-medium leading-tight">
                                Uploading a new version archives the current one automatically.
                            </p>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-6 pt-2 flex items-center gap-3">
                    <button
                        onClick={onClose}
                        className="flex-1 px-4 py-3 border border-gray-200 rounded-xl text-sm font-bold text-gray-600 hover:bg-gray-50 transition-all"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={() => onSave(type, payload)}
                        disabled={isUploadDisabled}
                        className="flex-1 bg-[#024d6d] hover:bg-[#013b54] text-white py-3 rounded-xl text-sm font-bold shadow-sm disabled:opacity-50 transition-all flex items-center justify-center gap-2"
                    >
                        {isSaving ? <Loader2 className="animate-spin" size={16} /> : null}
                        {isSaving ? 'Uploading...' : 'Upload'}
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
};

const AssignModal = ({ open, mode, list, selectedIds, onClose, onSave, isSaving }) => {
    const [ids, setIds] = useState(selectedIds);
    const [q, setQ] = useState('');
    const [draftFilters, setDraftFilters] = useState({
        source: '',
        country: '',
        state: '',
        city: ''
    });
    const [appliedQ, setAppliedQ] = useState('');
    const [appliedFilters, setAppliedFilters] = useState({
        source: '',
        country: '',
        state: '',
        city: ''
    });
    const [agentItems, setAgentItems] = useState([]);
    const [agentPage, setAgentPage] = useState(1);
    const [hasMoreAgents, setHasMoreAgents] = useState(true);
    const [isAgentLoading, setIsAgentLoading] = useState(false);
    const [isAgentLoadingMore, setIsAgentLoadingMore] = useState(false);
    const [agentFilterOptions, setAgentFilterOptions] = useState({
        sources: [],
        countries: [],
        states: [],
        cities: []
    });
    const requestRef = React.useRef(0);

    useEffect(() => { if (open) setIds(selectedIds); }, [open, selectedIds]);
    useEffect(() => {
        if (open) {
            setQ('');
            setDraftFilters({ source: '', country: '', state: '', city: '' });
            setAppliedQ('');
            setAppliedFilters({ source: '', country: '', state: '', city: '' });
        }
    }, [open, mode]);

    const toggle = (id) => setIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

    const getPersonName = (item) => {
        if (mode === 'counsellor') {
            return item.fullName || [item.firstName, item.lastName].filter(Boolean).join(' ') || item.name || 'Unknown';
        }
        return [item.firstName, item.lastName].filter(Boolean).join(' ') || item.fullName || item.name || 'Unknown';
    };

    const getPhone = (item) => {
        const code = String(item.countryCode || '').trim();
        const phone = String(item.phone || '').trim();
        if (!phone) return '-';
        if (code && phone.startsWith(code)) return phone;
        return `${code ? `${code} ` : ''}${phone}`.trim();
    };

    const handleApplyFilters = () => {
        setAppliedQ(q.trim());
        setAppliedFilters(draftFilters);
    };

    const handleResetFilters = () => {
        setQ('');
        const empty = { source: '', country: '', state: '', city: '' };
        setDraftFilters(empty);
        setAppliedQ('');
        setAppliedFilters(empty);
    };

    const fetchAgents = useCallback(async (pageNo, append = false) => {
        if (mode !== 'agent') return;
        if (append) setIsAgentLoadingMore(true);
        else setIsAgentLoading(true);

        const reqId = ++requestRef.current;
        try {
            const params = {
                page: pageNo,
                limit: 40,
                status: 'approved',
                search: appliedQ || undefined,
                source: appliedFilters.source || undefined,
                country: appliedFilters.country || undefined,
                state: appliedFilters.state || undefined,
                city: appliedFilters.city || undefined
            };

            const res = await apiClient.get('/agents', { params });
            if (reqId !== requestRef.current) return;

            const rows = res.data?.data || [];
            const pg = res.data?.pagination || {};
            const currentPage = Number(pg.page) || pageNo;
            const totalPages = Number(pg.totalPages) || 1;

            setAgentItems(prev => append ? [...prev, ...rows] : rows);
            setAgentPage(currentPage);
            setHasMoreAgents(currentPage < totalPages);
        } catch {
            if (!append) setAgentItems([]);
            setHasMoreAgents(false);
        } finally {
            setIsAgentLoading(false);
            setIsAgentLoadingMore(false);
        }
    }, [mode, appliedQ, appliedFilters]);

    useEffect(() => {
        if (!open || mode !== 'agent') return;
        setAgentItems([]);
        setAgentPage(1);
        setHasMoreAgents(true);
        fetchAgents(1, false);
    }, [open, mode, appliedFilters, appliedQ, fetchAgents]);

    useEffect(() => {
        if (!open || mode !== 'agent') return;

        let active = true;
        const loadOptions = async () => {
            try {
                const [sourceRes, locationRes] = await Promise.all([
                    apiClient.get('/agents/bulk/unique-values', { params: { field: 'source' } }),
                    apiClient.get('/agents/locations/unique', {
                        params: {
                            status: 'approved',
                            country: draftFilters.country || undefined,
                            state: draftFilters.state || undefined
                        }
                    })
                ]);
                if (!active) return;
                const locationData = locationRes.data?.data || {};
                setAgentFilterOptions({
                    sources: sourceRes.data?.data || [],
                    countries: locationData.countries || [],
                    states: locationData.states || [],
                    cities: locationData.cities || []
                });
            } catch {
                if (!active) return;
                setAgentFilterOptions({ sources: [], countries: [], states: [], cities: [] });
            }
        };

        loadOptions();
        return () => { active = false; };
    }, [open, mode, draftFilters.country, draftFilters.state]);

    const handleAgentScroll = (e) => {
        if (mode !== 'agent' || isAgentLoading || isAgentLoadingMore || !hasMoreAgents) return;

        const el = e.currentTarget;
        const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
        if (remaining < 220) {
            fetchAgents(agentPage + 1, true);
        }
    };

    const filteredList = useMemo(() => {
        const sourceList = mode === 'agent' ? agentItems : list;
        if (mode === 'agent') return sourceList;

        const query = q.trim().toLowerCase();

        return sourceList.filter((item) => {
            const name = getPersonName(item);
            const uniqueId = item.uniqueId || '';
            const email = item.email || '';

            const matchesSearch = !query || [name, uniqueId, email, item.companyName, item.phone]
                .filter(Boolean)
                .some(v => String(v).toLowerCase().includes(query));

            if (!matchesSearch) return false;
            return true;
        });
    }, [list, agentItems, q, mode]);

    const displayedAgentItems = mode === 'agent' ? agentItems : [];
    const allDisplayedSelected = displayedAgentItems.length > 0 && displayedAgentItems.every(item => ids.includes(item._id));

    const toggleSelectAllAgents = () => {
        if (allDisplayedSelected) {
            setIds(prev => prev.filter(id => !displayedAgentItems.some(item => item._id === id)));
            return;
        }

        setIds(prev => {
            const next = new Set(prev);
            displayedAgentItems.forEach(item => next.add(item._id));
            return Array.from(next);
        });
    };

    if (!open) return null;

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className={`bg-white rounded-[2.5rem] ${mode === 'agent' ? 'sm:max-w-6xl' : 'sm:max-w-4xl'} p-8 border-none shadow-2xl`}>
                <DialogHeader>
                    <DialogTitle className="text-2xl font-black text-gray-900 tracking-tight">
                        {mode === 'counsellor' ? 'Assign Counsellors' : 'Assign Agents'}
                    </DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-6">
                    {mode === 'agent' ? (
                        <div className="space-y-2">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                                <select
                                    value={draftFilters.source}
                                    onChange={(e) => setDraftFilters(prev => ({ ...prev, source: e.target.value }))}
                                    className="px-3 py-2.5 bg-gray-50 border border-gray-100 rounded-xl text-xs text-gray-600"
                                >
                                    <option value="">All Sources</option>
                                    {(agentFilterOptions.sources || []).map(v => <option key={v} value={v}>{v}</option>)}
                                </select>
                                <select
                                    value={draftFilters.country}
                                    onChange={(e) => setDraftFilters(prev => ({ ...prev, country: e.target.value, state: '', city: '' }))}
                                    className="px-3 py-2.5 bg-gray-50 border border-gray-100 rounded-xl text-xs text-gray-600"
                                >
                                    <option value="">All Countries</option>
                                    {(agentFilterOptions.countries || []).map(v => <option key={v} value={v}>{v}</option>)}
                                </select>
                                <select
                                    value={draftFilters.state}
                                    onChange={(e) => setDraftFilters(prev => ({ ...prev, state: e.target.value, city: '' }))}
                                    className="px-3 py-2.5 bg-gray-50 border border-gray-100 rounded-xl text-xs text-gray-600"
                                >
                                    <option value="">All States</option>
                                    {(agentFilterOptions.states || []).map(v => <option key={v} value={v}>{v}</option>)}
                                </select>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                                <select
                                    value={draftFilters.city}
                                    onChange={(e) => setDraftFilters(prev => ({ ...prev, city: e.target.value }))}
                                    className="px-3 py-2.5 bg-gray-50 border border-gray-100 rounded-xl text-xs text-gray-600"
                                >
                                    <option value="">All Cities</option>
                                    {(agentFilterOptions.cities || []).map(v => <option key={v} value={v}>{v}</option>)}
                                </select>

                                <div className="relative">
                                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" size={16} />
                                    <input
                                        type="text"
                                        placeholder="Search agent..."
                                        className="w-full pl-11 pr-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl text-sm"
                                        value={q}
                                        onChange={e => setQ(e.target.value)}
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={handleApplyFilters}
                                        className="px-4 py-3 bg-primary-600 text-white rounded-2xl text-xs font-black uppercase tracking-widest"
                                    >
                                        Apply
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleResetFilters}
                                        className="px-4 py-3 bg-gray-100 text-gray-600 rounded-2xl text-xs font-black uppercase tracking-widest"
                                    >
                                        Reset
                                    </button>
                                </div>
                            </div>

                            <div className="text-xs font-semibold text-gray-400 px-1">
                                Loaded: {agentItems.length}{hasMoreAgents ? ' +' : ''}
                            </div>
                        </div>
                    ) : (
                        <div className="relative">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" size={16} />
                            <input type="text" placeholder="Search counsellor..." className="w-full pl-11 pr-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl text-sm" value={q} onChange={e => setQ(e.target.value)} />
                        </div>
                    )}

                    <div
                        onScroll={mode === 'agent' ? handleAgentScroll : undefined}
                        className={`${mode === 'agent' ? 'max-h-[420px]' : 'max-h-[360px]'} overflow-y-auto pr-2 custom-scrollbar`}
                    >
                        {mode === 'agent' && isAgentLoading && (
                            <div className="py-6 text-center text-sm text-gray-400 font-semibold">Loading agents...</div>
                        )}

                        {filteredList.length === 0 && !isAgentLoading && (
                            <div className="py-8 text-center text-sm text-gray-400 font-semibold">No records found</div>
                        )}

                        {mode === 'counsellor' ? (
                            <div className="space-y-2">
                                <div className="grid grid-cols-1 md:grid-cols-6 gap-2 px-2 pb-1 text-[10px] font-black uppercase tracking-wider text-gray-400">
                                    <span>Unique ID</span>
                                    <span>Name</span>
                                    <span>Email</span>
                                    <span>Phone</span>
                                    <span>Designation</span>
                                    <span>Branch</span>
                                </div>
                                {filteredList.map((item) => {
                                    const name = getPersonName(item);
                                    const branch = item.companyName || '-';
                                    return (
                                        <div
                                            key={item._id}
                                            onClick={() => toggle(item._id)}
                                            className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${ids.includes(item._id) ? 'bg-primary-50 border-primary-500 shadow-sm' : 'bg-gray-50 border-gray-100 hover:border-gray-200'}`}
                                        >
                                            <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-center">
                                                <p className="text-xs font-black text-gray-900 truncate">{item.uniqueId || '-'}</p>
                                                <p className="text-xs font-bold text-gray-700 truncate">{name}</p>
                                                <p className="text-xs text-gray-600 truncate">{item.email || '-'}</p>
                                                <p className="text-xs text-gray-600 truncate">{getPhone(item)}</p>
                                                <p className="text-xs text-gray-600 truncate">{item.designation || '-'}</p>
                                                <div className="flex items-center justify-between gap-2">
                                                    <p className="text-xs text-gray-600 truncate">{branch}</p>
                                                    {ids.includes(item._id) && <CheckCircle size={16} className="text-primary-600 shrink-0" />}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <div className="grid grid-cols-[56px_minmax(0,2fr)_minmax(0,1.6fr)_minmax(0,1.5fr)] gap-3 px-2 pb-1 text-[10px] font-black uppercase tracking-wider text-gray-400 items-center">
                                    <label className="flex items-center justify-center">
                                        <input
                                            type="checkbox"
                                            checked={allDisplayedSelected}
                                            onChange={toggleSelectAllAgents}
                                            className="w-4 h-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                                        />
                                    </label>
                                    <span>Agent Detail</span>
                                    <span>Contact Detail</span>
                                    <span>Location</span>
                                </div>
                                {filteredList.map((item) => {
                                    const name = getPersonName(item);
                                    const location = [item.country, item.state, item.city].filter(Boolean).join(', ');
                                    return (
                                        <div
                                            key={item._id}
                                            onClick={() => toggle(item._id)}
                                            className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${ids.includes(item._id) ? 'bg-primary-50 border-primary-500 shadow-sm' : 'bg-gray-50 border-gray-100 hover:border-gray-200'}`}
                                        >
                                            <div className="grid grid-cols-[56px_minmax(0,2fr)_minmax(0,1.6fr)_minmax(0,1.5fr)] gap-3 items-center">
                                                <label
                                                    className="flex items-center justify-center"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={ids.includes(item._id)}
                                                        onChange={() => toggle(item._id)}
                                                        className="w-4 h-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                                                    />
                                                </label>
                                                <div className="min-w-0 space-y-0.5">
                                                    <p className="text-xs font-black text-gray-900 truncate">{item.uniqueId || '-'}</p>
                                                    <p className="text-xs font-bold text-gray-700 truncate">{name}</p>
                                                    <p className="text-[11px] text-gray-500 truncate">{item.companyName || '-'}</p>
                                                </div>
                                                <div className="min-w-0 space-y-0.5">
                                                    <p className="text-xs font-semibold text-gray-700 truncate">{getPhone(item)}</p>
                                                    <p className="text-xs text-gray-600 truncate">{item.email || '-'}</p>
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-xs text-gray-600 truncate">{location || '-'}</p>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}

                                {mode === 'agent' && isAgentLoadingMore && (
                                    <div className="py-3 text-center text-xs text-gray-400 font-semibold">Loading more agents...</div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
                <DialogFooter>
                    <button onClick={() => onSave(ids)} disabled={isSaving} className="w-full bg-primary-600 text-white py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all">
                        {isSaving ? 'Saving...' : 'Save Selection'}
                    </button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

export default FeeStructureManage;
