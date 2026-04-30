import React, { useState, useEffect } from 'react';
import apiClient from '../../services/apiClient';
import { FiDownload, FiFileText, FiLoader, FiExternalLink, FiInfo } from 'react-icons/fi';
import { useToast } from '../../components/ui/toast';
import PageHeader from "../../components/layout/PageHeader";
import { format } from "date-fns";

const MyAuthorizationLetter = () => {
    const backendUrl = (import.meta.env.VITE_API_URL || '').replace('/api', '');
    const [letter, setLetter] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const fetchMyLetter = async () => {
        try {
            setLoading(true);
            const response = await apiClient.get('/sub-agent-authorization-letters/my-letter');
            if (response.data.success) {
                setLetter(response.data.data);
            }
        } catch (err) {
            console.error('Error fetching authorization letter:', err);
            setError(err.response?.data?.message || 'Failed to load authorization letter.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchMyLetter();
    }, []);

    const getFileUrl = () => {
        if (!letter?.documentUrl) return "#";
        const cleanPath = letter.documentUrl.startsWith('/') ? letter.documentUrl.substring(1) : letter.documentUrl;
        return `${backendUrl}/${cleanPath}`;
    };

    if (loading) {
        return (
            <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
                <PageHeader 
                    title="Authorization Letter" 
                    subtitle="Access your official recruitment credentials"
                    breadcrumbs={[
                        { label: "Dashboard", link: "/dashboard" },
                        { label: "Authorization Letter" },
                    ]}
                />
                <div className="flex flex-col items-center justify-center mt-20">
                    <FiLoader className="w-10 h-10 text-blue-500 animate-spin mb-4" />
                    <p className="text-slate-500 font-medium">Fetching official document...</p>
                </div>
            </div>
        );
    }

    if (error || !letter) {
        return (
            <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
                <PageHeader 
                    title="Authorization Letter" 
                    subtitle="Access your official recruitment credentials"
                    breadcrumbs={[
                        { label: "Dashboard", link: "/dashboard" },
                        { label: "Authorization Letter" },
                    ]}
                />
                <div className="mt-8 max-w-6xl mx-auto">
                    <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 shadow-sm">
                        <div className="h-16 w-16 bg-slate-100 text-slate-500 rounded-2xl flex items-center justify-center mx-auto mb-5">
                            <FiFileText size={30} />
                        </div>
                        <h3 className="text-xl font-black text-slate-800 mb-2 uppercase tracking-tight">No document found</h3>
                        <p className="text-slate-500 text-sm font-medium max-w-md mx-auto">
                            Your official authorization letter has not been issued yet.
                        </p>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
            <PageHeader 
                title="Authorization Letter" 
                subtitle="View and download your official authorization letter"
                breadcrumbs={[
                    { label: "Dashboard", link: "/dashboard" },
                    { label: "Authorization Letter" },
                ]}
            />

            <div className="mt-8 max-w-6xl mx-auto">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
                    <p className="text-sm text-slate-500 font-medium tracking-tight">
                        Access your verified business documents and official certificates.
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm hover:shadow-md transition-all flex flex-col justify-between group h-fit max-w-sm">
                        <div>
                            <div className="flex items-start justify-between mb-5 gap-3">
                                <div className="h-12 w-12 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                    <FiFileText size={24} />
                                </div>
                                <span className="px-3 py-1 bg-blue-50 text-blue-700 text-[10px] font-black uppercase tracking-[0.15em] rounded-full">
                                    Official
                                </span>
                            </div>
                            <h4 className="text-lg font-black text-slate-800 mb-1 uppercase tracking-tight break-words leading-tight">
                                {letter.templateName || 'Authorization Letter'}
                            </h4>
                            <p className="text-[11px] text-slate-400 font-bold mb-6 uppercase tracking-widest">
                                Issued on {format(new Date(letter.date), 'dd MMM yyyy')}
                            </p>
                        </div>
                        
                        <div className="flex flex-col gap-2">
                            <a 
                                href={getFileUrl()}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 py-3 rounded-xl font-bold transition-all text-xs uppercase tracking-widest"
                            >
                                <FiExternalLink size={14} />
                                Open PDF
                            </a>
                            <a 
                                href={getFileUrl()}
                                download={`Authorization_Letter_${letter.refNoValue || 'Document'}.pdf`}
                                className="w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-black text-white py-3 rounded-xl font-bold transition-all text-xs uppercase tracking-widest shadow-lg shadow-slate-200"
                            >
                                <FiDownload size={14} />
                                Download PDF
                            </a>
                        </div>
                    </div>
                </div>

                <div className="mt-12 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
                        <div className="h-12 w-12 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 shrink-0 border border-slate-100">
                            <FiInfo size={24} />
                        </div>
                        <div>
                            <h5 className="text-base font-black text-slate-800 mb-1 uppercase tracking-tight">Important Information</h5>
                            <p className="text-sm text-slate-500 font-medium leading-relaxed max-w-4xl">
                                Your official authorization letter is maintained by the CRM. This document certifies your status as an authorized recruitment partner. If you have any concerns regarding the issued details, please contact your parent agency administrator.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default MyAuthorizationLetter;
