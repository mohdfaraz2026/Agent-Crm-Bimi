import React, { useState, useEffect } from "react";
import PageHeader from "../../components/layout/PageHeader";
import { FiFileText, FiDownload, FiInfo, FiRefreshCw, FiUser, FiCheckCircle } from "react-icons/fi";
import { documentService } from "../../services/documentService";
import { useToast } from "../../components/ui/toast";
import { format } from "date-fns";
import { REQUIRED_AGENT_DOCUMENTS } from "../../utils/constants";

const MyDocuments = () => {
  const [documents, setDocuments] = useState({ issued: [], profile: [] });
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  const getFileUrl = (url) => {
    if (!url) return "#";
    const baseUrl = (import.meta.env.VITE_API_URL || '').replace('/api', '');
    return `${baseUrl}/${url}`;
  };

  const getDocLabel = (key) => {
    const normalizedKey = String(key || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (normalizedKey === 'authorizationletter' || normalizedKey === 'authorisationletter') {
      return 'Authorization Letter';
    }

    return REQUIRED_AGENT_DOCUMENTS.find(d => d.key === key)?.label || key.replace(/([A-Z])/g, ' $1').trim();
  };

  const fetchDocuments = async () => {
    try {
      setLoading(true);
      const res = await documentService.getMyDocuments();
      if (res.success) {
        setDocuments(res.data);
      }
    } catch (error) {
      toast.error("Failed to fetch documents");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, []);

  const hasDocuments = documents.issued.length > 0 || documents.profile.length > 0;

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
      <PageHeader 
        title="My Documents" 
        subtitle="View and download your official authorization letters and profile certificates"
        breadcrumbs={[
          { label: "Dashboard", link: "/dashboard" },
          { label: "My Documents" },
        ]}
      />

      <div className="mt-6 max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
          <p className="text-sm text-slate-500 font-medium">
            Access your verified business documents and official certificates.
          </p>
          <button
            onClick={fetchDocuments}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 transition-all shadow-sm text-sm font-semibold disabled:opacity-60"
          >
            <FiRefreshCw className={loading ? "animate-spin" : ""} size={15} />
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-44 bg-white rounded-2xl animate-pulse shadow-sm border border-slate-200"></div>
            ))}
          </div>
        ) : !hasDocuments ? (
          <div className="bg-white rounded-2xl p-8 sm:p-12 text-center border border-slate-200 shadow-sm">
            <div className="h-16 w-16 bg-slate-100 text-slate-500 rounded-2xl flex items-center justify-center mx-auto mb-5">
              <FiFileText size={30} />
            </div>
            <h3 className="text-xl font-black text-slate-800 mb-2">No documents found</h3>
            <p className="text-slate-500 text-sm font-medium max-w-md mx-auto">
              Your issued documents and verified profile files will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-10">
            {/* 1. Official Issued Letters */}
            {documents.issued.length > 0 && (
                <div>
                    <div className="flex items-center gap-3 mb-4">
                        <div className="h-8 w-8 bg-blue-600 text-white rounded-lg flex items-center justify-center shadow-md shadow-blue-100">
                            <FiCheckCircle size={16} />
                        </div>
                        <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">Official Issued Letters</h3>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {documents.issued.map((doc) => (
                            <div key={doc._id} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:shadow-md transition-all flex flex-col justify-between group">
                                <div>
                                    <div className="flex items-start justify-between mb-4 gap-3">
                                        <div className="h-11 w-11 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                                            <FiFileText size={22} />
                                        </div>
                                        <span className="px-2.5 py-1 bg-blue-50 text-blue-700 text-[10px] font-black uppercase tracking-widest rounded-full">
                                            Official
                                        </span>
                                    </div>
                                    <h4 className="text-base font-black text-slate-800 mb-1 uppercase tracking-tight break-words">
                                        {doc.templateName}
                                    </h4>
                                    <p className="text-[10px] text-slate-400 font-bold mb-4 uppercase tracking-widest">
                                        Issued on {format(new Date(doc.date), 'dd MMM yyyy')}
                                    </p>
                                </div>
                                <a 
                                    href={getFileUrl(doc.documentUrl)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-black text-white py-2.5 rounded-xl font-bold transition-all text-xs"
                                >
                                    <FiDownload size={14} />
                                    Download PDF
                                </a>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* 2. Profile Documents */}
            {documents.profile.length > 0 && (
                <div>
                    <div className="flex items-center gap-3 mb-4">
                        <div className="h-8 w-8 bg-emerald-600 text-white rounded-lg flex items-center justify-center shadow-md shadow-emerald-100">
                            <FiUser size={16} />
                        </div>
                        <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">Profile Documents</h3>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {documents.profile.map((doc) => (
                            <div key={doc._id} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:shadow-md transition-all flex flex-col justify-between group">
                                <div>
                                    <div className="flex items-start justify-between mb-4 gap-3">
                                        <div className="h-11 w-11 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                                            <FiFileText size={22} />
                                        </div>
                                        <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 text-[10px] font-black uppercase tracking-widest rounded-full">
                                            Verified
                                        </span>
                                    </div>
                                    <h4 className="text-base font-black text-slate-800 mb-1 uppercase tracking-tight break-words">
                                        {getDocLabel(doc.templateName)}
                                    </h4>
                                    <p className="text-[10px] text-slate-400 font-bold mb-4 uppercase tracking-widest">
                                        Uploaded on {format(new Date(doc.date), 'dd MMM yyyy')}
                                    </p>
                                </div>
                                <a 
                                    href={getFileUrl(doc.documentUrl)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl font-bold transition-all text-xs"
                                >
                                    <FiDownload size={14} />
                                    Download File
                                </a>
                            </div>
                        ))}
                    </div>
                </div>
            )}
          </div>
        )}

        <div className="mt-12 bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-sm">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
                <div className="h-12 w-12 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-500 shrink-0">
                    <FiInfo size={24} />
                </div>
                <div>
                    <h5 className="text-base font-black text-slate-800 mb-1 uppercase tracking-tight">Important Information</h5>
                    <p className="text-sm text-slate-500 font-medium leading-relaxed max-w-3xl">
                        Your official authorization letters and profile documents are maintained by the CRM. If you update your profile documents, the latest versions will reflect here after verification. For any concerns regarding missing documents, please contact support.
                    </p>
                </div>
            </div>
        </div>
      </div>
    </div>
  );
};

export default MyDocuments;
