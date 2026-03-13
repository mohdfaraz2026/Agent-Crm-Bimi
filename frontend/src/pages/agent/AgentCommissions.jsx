import React, { useState, useEffect, useMemo } from 'react';
import {
    FiSearch, FiGlobe, FiMapPin, FiInfo,
    FiExternalLink, FiList, FiRefreshCw,
    FiCopy, FiCheck
} from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import PageHeader from '../../components/layout/PageHeader';
import { commissionService } from '../../services/commissionService';

const AgentCommissions = () => {
    const [documents, setDocuments] = useState([]);
    const [loading, setLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [copiedId, setCopiedId] = useState(null);

    const BACKEND_URL = import.meta.env.VITE_API_URL.replace('/api', '');

    useEffect(() => {
        fetchDocuments();
    }, []);

    const fetchDocuments = async () => {
        setLoading(true);
        try {
            const res = await commissionService.getCommissionDocuments();
            setDocuments(res?.data || res || []);
        } catch (err) {
            console.error('Fetch Documents Error:', err);
            toast.error("Failed to load commission documents");
        } finally {
            setLoading(false);
        }
    };

    const getFullUrl = (url) => {
        if (!url) return '';
        if (url.startsWith('http')) return url;
        return `${BACKEND_URL}${url}`;
    };

    const handleCopyUrl = (url, id) => {
        const fullUrl = getFullUrl(url);
        navigator.clipboard.writeText(fullUrl);
        setCopiedId(id);
        toast.success("URL copied to clipboard!");
        setTimeout(() => setCopiedId(null), 2000);
    };

    const filteredDocuments = useMemo(() => {
        if (!searchTerm) return documents;
        const term = searchTerm.toLowerCase();
        return documents.filter(doc =>
            doc.university_program_id?.name?.toLowerCase().includes(term) ||
            doc.university_program_id?.country?.toLowerCase().includes(term)
        );
    }, [documents, searchTerm]);

    return (
        <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Commissions' }
                ]}
            />

            <div className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800">Commission Content</h1>
                    <p className="text-slate-500 text-sm mt-1">View commission documents for your assigned universities</p>
                </div>
                <button
                    onClick={fetchDocuments}
                    disabled={loading}
                    className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 transition-all shadow-sm flex items-center gap-2 text-sm font-semibold"
                >
                    <FiRefreshCw className={`${loading ? 'animate-spin' : ''}`} />
                    {loading ? 'Refreshing...' : 'Refresh'}
                </button>
            </div>

            {/* LIST WITH SEARCH */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-4 md:p-6 border-b border-slate-100 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2 whitespace-nowrap">
                            <FiList className="text-indigo-600" />
                            Available Commissions
                        </h3>
                        <span className="text-xs font-bold text-slate-400 bg-white px-2.5 py-1 rounded-lg border border-slate-200 uppercase tracking-widest hidden sm:inline-block">
                            {filteredDocuments.length} Result{filteredDocuments.length !== 1 ? 's' : ''}
                        </span>
                    </div>

                    <div className="relative w-full md:w-72">
                        <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                        <input
                            type="text"
                            placeholder="Search country or university..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all outline-none font-medium"
                        />
                    </div>
                </div>

                {loading ? (
                    <div className="p-12 text-center">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto mb-4"></div>
                        <p className="text-slate-500 font-medium">Loading assigned documents...</p>
                    </div>
                ) : filteredDocuments.length === 0 ? (
                    <div className="p-12 text-center">
                        <FiInfo className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                        <p className="text-slate-400 font-medium italic">
                            {searchTerm ? `No results found for "${searchTerm}"` : "No commission documents shared with you yet."}
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-slate-50/50 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] border-b border-slate-100">
                                <tr>
                                    <th className="px-6 py-4 w-16">SN</th>
                                    <th className="px-6 py-4">Country</th>
                                    <th className="px-6 py-4">University</th>
                                    <th className="px-6 py-4">URL</th>
                                    <th className="px-6 py-4 w-32 text-center">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100/50">
                                {filteredDocuments.map((doc, index) => (
                                    <tr key={doc._id} className="hover:bg-slate-50/30 transition-colors group/row">
                                        <td className="px-6 py-4 text-sm font-medium text-slate-400">{index + 1}</td>
                                        <td className="px-6 py-4">
                                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                                                {doc.university_program_id?.country || 'N/A'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="font-bold text-slate-700 text-sm">
                                                {doc.university_program_id?.name || 'Unknown University'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <button
                                                onClick={() => handleCopyUrl(doc.fileUrl || doc.url, doc._id)}
                                                className={`p-1.5 rounded-md transition-all flex items-center gap-1.5 text-xs font-semibold ${copiedId === doc._id
                                                    ? 'bg-green-50 text-green-600'
                                                    : 'text-slate-400 hover:text-indigo-600 hover:bg-indigo-50'
                                                    }`}
                                                title="Copy Link"
                                            >
                                                {copiedId === doc._id ? <FiCheck size={14} /> : <FiCopy size={14} />}
                                                {copiedId === doc._id ? 'Link Copied' : 'Copy Link'}
                                            </button>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            {(doc.fileUrl || doc.url) && (
                                                <a
                                                    href={getFullUrl(doc.fileUrl || doc.url)}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-600 rounded-lg text-xs font-bold hover:bg-indigo-600 hover:text-white transition-all shadow-sm"
                                                    title="View Document"
                                                >
                                                    <FiExternalLink size={14} /> View
                                                </a>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default AgentCommissions;
