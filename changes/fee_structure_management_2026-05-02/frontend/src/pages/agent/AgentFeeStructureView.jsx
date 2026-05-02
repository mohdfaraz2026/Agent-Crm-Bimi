import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
    FiArrowLeft, FiDownload, FiShare2, FiFile, FiFileText,
    FiImage, FiVideo, FiPlay, FiExternalLink, FiGlobe,
    FiAlertCircle, FiEye,
} from 'react-icons/fi';
import { MdSchool } from 'react-icons/md';
import PageHeader from '../../components/layout/PageHeader';
import apiClient from '../../services/apiClient';
import { useToast } from '../../components/ui/toast';
import { ROLES } from '../../utils/constants';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '../../components/ui/dialog';

/* ─── Helpers ─────────────────────────────────────────────── */
const formatSize = (bytes) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const isVideoUrl = (url) => {
    if (!url) return false;
    return (
        /\.(mp4|webm|mov|avi)(\?.*)?$/i.test(url) ||
        url.includes('youtube.com') ||
        url.includes('youtu.be') ||
        url.includes('vimeo.com')
    );
};

const getYoutubeEmbedUrl = (url) => {
    const ytMatch = url.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`;
    const vimeoMatch = url.match(/vimeo\.com\/(\d+)/);
    if (vimeoMatch) return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
    return url;
};

const DOC_TYPE_LABELS = {
    hostel_application: 'Hostel Application',
    admission_form: 'Admission Form',
    brochure: 'Brochure',
    invitation_letter: 'Invitation Letter',
    other: 'Other',
};

/* ─── Main Component ──────────────────────────────────────── */
const AgentFeeStructureView = () => {
    const { universityId } = useParams();
    const navigate = useNavigate();
    const toast = useToast();
    const { user } = useSelector((state) => state.auth);

    const isAgent = user?.role === ROLES.AGENT || user?.role === ROLES.AGENT_STAFF;
    const feeType = isAgent ? 'b2b' : 'b2c'; // b2b for agents, b2c for counsellors

    const [university, setUniversity] = useState(null);
    const [feeStructures, setFeeStructures] = useState([]);
    const [documents, setDocuments] = useState([]);
    const [media, setMedia] = useState([]);
    const [loading, setLoading] = useState(true);

    const [previewMedia, setPreviewMedia] = useState(null);
    const [activeTab, setActiveTab] = useState('fee'); // fee | docs | media

    useEffect(() => {
        const fetchAll = async () => {
            try {
                setLoading(true);
                const [univRes, feesRes, docsRes, mediaRes] = await Promise.all([
                    apiClient.get(`/fee-structures/universities/${universityId}`),
                    apiClient.get(`/fee-structures/university/${universityId}`),
                    apiClient.get(`/fee-structures/university/${universityId}/documents`),
                    apiClient.get(`/fee-structures/university/${universityId}/media`),
                ]);
                if (univRes.data.success) setUniversity(univRes.data.data);
                if (feesRes.data.success) setFeeStructures(feesRes.data.data || []);
                if (docsRes.data.success) setDocuments(docsRes.data.data || []);
                if (mediaRes.data.success) setMedia(mediaRes.data.data || []);
            } catch (err) {
                toast.error('Failed to load fee structure data');
            } finally {
                setLoading(false);
            }
        };
        fetchAll();
    }, [universityId]);

    // Filter fee structures by type (b2b for agent, b2c for counsellor) — only current version
    const filteredFees = useMemo(
        () => feeStructures.filter((f) => f.type === feeType && f.is_current),
        [feeStructures, feeType]
    );

    // Filter documents by visibility
    const filteredDocs = useMemo(() => {
        return documents.filter((d) => {
            if (!d.visibility || d.visibility === 'all') return true;
            if (isAgent) return d.visibility === 'b2b';
            // counsellor: b2c or counsellor
            return d.visibility === 'b2c' || d.visibility === 'counsellor';
        });
    }, [documents, isAgent]);

    // Group docs by label/type
    const docGroups = useMemo(() => {
        const groups = {};
        filteredDocs.forEach((doc) => {
            const key = doc.doc_label || DOC_TYPE_LABELS[doc.doc_type] || 'Other';
            if (!groups[key]) groups[key] = [];
            groups[key].push(doc);
        });
        return groups;
    }, [filteredDocs]);

    const photoMedia = useMemo(() => media.filter((m) => m.media_type === 'image'), [media]);
    const videoMedia = useMemo(() => media.filter((m) => m.media_type === 'video'), [media]);

    const handleShare = async (url, label) => {
        try {
            if (navigator.share) {
                await navigator.share({ title: label, url });
            } else {
                await navigator.clipboard.writeText(url);
                toast.success('Link copied to clipboard');
            }
        } catch {
            toast.error('Could not share');
        }
    };

    const handleDownload = (url, name) => {
        const a = document.createElement('a');
        a.href = url;
        a.download = name || 'download';
        a.target = '_blank';
        a.click();
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50">
                <div className="p-4 sm:p-6">
                    <PageHeader
                        breadcrumbs={[
                            { label: 'Dashboard', link: '/dashboard' },
                            { label: 'Fee Structure', link: '/agent/fee-structures' },
                            { label: 'Loading…' }
                        ]}
                    />
                    <div className="space-y-4">
                        {Array.from({ length: 3 }).map((_, i) => (
                            <div key={i} className="bg-white rounded-xl border border-gray-100 p-5 animate-pulse h-24" />
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    const tabs = [
        { id: 'fee', label: `Fee Structure (${filteredFees.length})` },
        { id: 'docs', label: `Documents (${filteredDocs.length})` },
        { id: 'media', label: `Media (${media.length})` },
    ];

    return (
        <div className="min-h-screen bg-gray-50">
            <div className="p-4 sm:p-6">
                <PageHeader
                    breadcrumbs={[
                        { label: 'Dashboard', link: '/dashboard' },
                        { label: 'Fee Structure', link: '/agent/fee-structures' },
                        { label: university?.name || universityId }
                    ]}
                />

                <div className="mb-6">
                    <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight uppercase">{university?.name || 'Fee Structure'}</h1>
                    {university?.country && <p className="text-gray-500 text-sm font-medium mt-1">{university.country}</p>}
                </div>
                {/* University header card */}
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 mb-6 flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
                        <MdSchool className="w-6 h-6 text-blue-600" />
                    </div>
                    <div>
                        <h2 className="text-lg font-semibold text-gray-900">{university?.name}</h2>
                        <div className="flex items-center gap-1.5 text-gray-500 mt-0.5">
                            <FiGlobe className="w-3.5 h-3.5" />
                            <span className="text-sm">{university?.country}</span>
                        </div>
                    </div>
                    <div className="ml-auto">
                        <span className={`text-xs font-semibold px-3 py-1 rounded-full ${isAgent ? 'bg-purple-50 text-purple-700' : 'bg-green-50 text-green-700'}`}>
                            {isAgent ? 'B2B' : 'B2C'}
                        </span>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex gap-1 bg-gray-100 rounded-lg p-1 mb-6 w-fit">
                    {tabs.map((t) => (
                        <button
                            key={t.id}
                            onClick={() => setActiveTab(t.id)}
                            className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === t.id ? 'bg-white shadow-sm text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                {/* ── Fee Structure Tab ── */}
                {activeTab === 'fee' && (
                    <div>
                        {filteredFees.length === 0 ? (
                            <EmptyState message={`No ${feeType.toUpperCase()} fee structure available`} />
                        ) : (() => {
                            const fee = filteredFees[0];
                            return (
                                <div className={`bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden`}>
                                    {/* Top accent bar */}
                                        <div className="h-1.5 w-full bg-linear-to-r from-primary-600 via-primary-500 to-primary-400" />

                                    <div className="p-8 flex flex-col items-center text-center gap-5">
                                        {/* Icon */}
                                            <div className="w-20 h-20 rounded-2xl flex items-center justify-center bg-primary-50">
                                                <FiFileText className="w-9 h-9 text-primary-600" />
                                        </div>

                                        {/* Info */}
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-center gap-2 flex-wrap">
                                                <h2 className="text-xl font-black text-gray-900">{fee.version}</h2>
                                                    <span className="text-xs px-2.5 py-1 rounded-full font-bold bg-primary-50 text-primary-700">
                                                    {fee.type?.toUpperCase()}
                                                </span>
                                                    <span className="text-xs px-2.5 py-1 rounded-full bg-primary-100 text-primary-700 font-bold">Current</span>
                                            </div>
                                            {fee.file_name && (
                                                <p className="text-sm text-gray-400">{fee.file_name}{fee.file_size ? ` · ${formatSize(fee.file_size)}` : ''}</p>
                                            )}
                                            <p className="text-xs text-gray-300">
                                                Updated {new Date(fee.createdAt || fee.updatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                                            </p>
                                        </div>

                                        {/* Action buttons */}
                                        <div className="flex items-center gap-3 flex-wrap justify-center pt-2">
                                            <button
                                                onClick={() => handleShare(fee.file_url, fee.version)}
                                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-primary-200 bg-primary-50 text-sm font-semibold text-primary-700 hover:bg-primary-100 transition-colors"
                                            >
                                                <FiShare2 className="w-4 h-4" /> Share
                                            </button>
                                            <a
                                                href={fee.file_url}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-primary-200 bg-primary-50 text-sm font-semibold text-primary-700 hover:bg-primary-100 transition-colors"
                                            >
                                                <FiExternalLink className="w-4 h-4" /> Open
                                            </a>
                                            <button
                                                onClick={() => handleDownload(fee.file_url, fee.file_name)}
                                                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-colors bg-primary-600 hover:bg-primary-700"
                                            >
                                                <FiDownload className="w-4 h-4" /> Download
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}
                    </div>
                )}

                {/* ── Documents Tab ── */}
                {activeTab === 'docs' && (
                    <div>
                        {Object.keys(docGroups).length === 0 ? (
                            <EmptyState message="No documents available" />
                        ) : (
                            <div className="space-y-5">
                                {Object.entries(docGroups).map(([label, docs]) => (
                                    <div key={label} className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                                        <div className="px-5 py-3 border-b border-gray-50 flex items-center gap-2">
                                            <FiFileText className="w-4 h-4 text-blue-500" />
                                            <span className="text-sm font-semibold text-gray-700">{label}</span>
                                            <span className="text-xs text-gray-400 ml-1">({docs.length})</span>
                                        </div>
                                        <div className="divide-y divide-gray-50">
                                            {docs.map((doc) => (
                                                <div key={doc._id} className="px-5 py-3 flex items-center gap-3 hover:bg-gray-50 transition-colors">
                                                    <FiFile className="w-4 h-4 text-gray-400 shrink-0" />
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm font-medium text-gray-700 truncate">{doc.doc_label || doc.file_name}</p>
                                                        {doc.file_size && <p className="text-xs text-gray-400">{formatSize(doc.file_size)}</p>}
                                                    </div>
                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                        <button
                                                            onClick={() => handleShare(doc.file_url, doc.doc_label)}
                                                            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
                                                            title="Share"
                                                        >
                                                            <FiShare2 className="w-3.5 h-3.5" />
                                                        </button>
                                                        <button
                                                            onClick={() => handleDownload(doc.file_url, doc.file_name)}
                                                            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-blue-600 transition-colors"
                                                            title="Download"
                                                        >
                                                            <FiDownload className="w-3.5 h-3.5" />
                                                        </button>
                                                        <a
                                                            href={doc.file_url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
                                                            title="Open"
                                                        >
                                                            <FiExternalLink className="w-3.5 h-3.5" />
                                                        </a>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* ── Media Tab ── */}
                {activeTab === 'media' && (
                    <div className="space-y-6">
                        {/* Photos */}
                        {photoMedia.length > 0 && (
                            <div>
                                <h3 className="text-sm font-semibold text-gray-600 mb-3 flex items-center gap-2">
                                    <FiImage className="w-4 h-4" /> Photos ({photoMedia.length})
                                </h3>
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                    {photoMedia.map((item) => (
                                        <PhotoCard
                                            key={item._id}
                                            item={item}
                                            onPreview={() => setPreviewMedia(item)}
                                            onShare={() => handleShare(item.file_url, item.title)}
                                            onDownload={() => handleDownload(item.file_url, item.file_name || item.title)}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Videos */}
                        {videoMedia.length > 0 && (
                            <div>
                                <h3 className="text-sm font-semibold text-gray-600 mb-3 flex items-center gap-2">
                                    <FiVideo className="w-4 h-4" /> Videos ({videoMedia.length})
                                </h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                                    {videoMedia.map((item) => (
                                        <VideoCard
                                            key={item._id}
                                            item={item}
                                            onPreview={() => setPreviewMedia(item)}
                                            onShare={() => handleShare(item.file_url, item.title)}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}

                        {photoMedia.length === 0 && videoMedia.length === 0 && (
                            <EmptyState message="No media available" />
                        )}
                    </div>
                )}
            </div>

            {/* Media Preview Dialog */}
            {previewMedia && (
                <Dialog open={!!previewMedia} onOpenChange={() => setPreviewMedia(null)}>
                    <DialogContent className="max-w-3xl">
                        <DialogHeader>
                            <DialogTitle className="text-sm font-semibold">{previewMedia.title}</DialogTitle>
                        </DialogHeader>
                        <div className="mt-2 rounded-lg overflow-hidden bg-black">
                            {previewMedia.media_type === 'image' ? (
                                <img
                                    src={previewMedia.file_url}
                                    alt={previewMedia.title}
                                    className="w-full max-h-[70vh] object-contain"
                                />
                            ) : isVideoUrl(previewMedia.file_url) && (previewMedia.file_url.includes('youtube') || previewMedia.file_url.includes('vimeo')) ? (
                                <iframe
                                    src={getYoutubeEmbedUrl(previewMedia.file_url)}
                                    className="w-full aspect-video"
                                    allow="autoplay; fullscreen"
                                    allowFullScreen
                                />
                            ) : (
                                <video
                                    src={previewMedia.file_url}
                                    controls
                                    className="w-full max-h-[70vh]"
                                />
                            )}
                        </div>
                    </DialogContent>
                </Dialog>
            )}
        </div>
    );
};

/* ─── Sub-components ──────────────────────────────────────── */
const EmptyState = ({ message }) => (
    <div className="flex flex-col items-center justify-center py-16 text-center">
        <FiAlertCircle className="w-10 h-10 text-gray-300 mb-2" />
        <p className="text-sm text-gray-500">{message}</p>
    </div>
);

const PhotoCard = ({ item, onPreview, onShare, onDownload }) => (
    <div className="group relative rounded-xl overflow-hidden bg-gray-100 aspect-square cursor-pointer" onClick={onPreview}>
        <img
            src={item.file_url}
            alt={item.title}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            onError={(e) => { e.target.src = ''; }}
        />
        {/* Overlay */}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all duration-200 flex flex-col justify-between p-2">
            <div className="opacity-0 group-hover:opacity-100 transition-opacity flex justify-end gap-1.5">
                <button
                    onClick={(e) => { e.stopPropagation(); onShare(); }}
                    className="w-7 h-7 bg-white/90 rounded-full flex items-center justify-center text-gray-700 hover:bg-white"
                >
                    <FiShare2 className="w-3.5 h-3.5" />
                </button>
                <button
                    onClick={(e) => { e.stopPropagation(); onDownload(); }}
                    className="w-7 h-7 bg-white/90 rounded-full flex items-center justify-center text-gray-700 hover:bg-white"
                >
                    <FiDownload className="w-3.5 h-3.5" />
                </button>
            </div>
            <p className="opacity-0 group-hover:opacity-100 transition-opacity text-white text-xs font-medium truncate">{item.title}</p>
        </div>
    </div>
);

const VideoCard = ({ item, onPreview, onShare }) => {
    const isExternal = item.file_url?.includes('youtube') || item.file_url?.includes('vimeo') || item.file_url?.includes('http') && !item.file_url?.includes(window.location.hostname);
    return (
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
            <div
                className="relative bg-gray-900 aspect-video flex items-center justify-center cursor-pointer group"
                onClick={onPreview}
            >
                {isExternal ? (
                    <div className="flex flex-col items-center gap-2 text-white/60">
                        <FiPlay className="w-10 h-10" />
                        <span className="text-xs">External Video</span>
                    </div>
                ) : (
                    <video src={item.file_url} className="w-full h-full object-cover opacity-70" />
                )}
                <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-12 h-12 bg-white/20 group-hover:bg-white/30 backdrop-blur-sm rounded-full flex items-center justify-center transition-all">
                        <FiPlay className="w-5 h-5 text-white ml-0.5" />
                    </div>
                </div>
            </div>
            <div className="p-3 flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-gray-800 truncate">{item.title}</p>
                <div className="flex gap-1.5 shrink-0">
                    <button onClick={onShare} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors">
                        <FiShare2 className="w-3.5 h-3.5" />
                    </button>
                    {!isExternal && (
                        <a
                            href={item.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
                        >
                            <FiExternalLink className="w-3.5 h-3.5" />
                        </a>
                    )}
                </div>
            </div>
        </div>
    );
};

export default AgentFeeStructureView;
