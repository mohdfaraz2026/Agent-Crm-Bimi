import React, { useState, useEffect } from "react";
import PageHeader from "../../components/layout/PageHeader";
import { FiFileText, FiDownload, FiInfo, FiRefreshCw } from "react-icons/fi";
import { documentService } from "../../services/documentService";
import { useToast } from "../../components/ui/toast";
import { format } from "date-fns";

const MyDocuments = () => {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  const getFileUrl = (url) => {
    const baseUrl = (import.meta.env.VITE_API_URL || '').replace('/api', '');
    return `${baseUrl}/${url}`;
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

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
      <PageHeader 
        title="My Documents" 
        subtitle="View and download your official authorization letters and certificates"
        breadcrumbs={[
          { label: "Dashboard", link: "/dashboard" },
          { label: "My Documents" },
        ]}
      />

      <div className="mt-6 max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <p className="text-sm text-slate-500 font-medium">
            Download the latest issued documents from one place.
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
            {[1, 2].map(i => (
              <div key={i} className="h-44 bg-white rounded-2xl animate-pulse shadow-sm border border-slate-200"></div>
            ))}
          </div>
        ) : documents.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 sm:p-12 text-center border border-slate-200 shadow-sm">
            <div className="h-16 w-16 bg-slate-100 text-slate-500 rounded-2xl flex items-center justify-center mx-auto mb-5">
              <FiFileText size={30} />
            </div>
            <h3 className="text-xl font-black text-slate-800 mb-2">No documents found</h3>
            <p className="text-slate-500 text-sm font-medium max-w-md mx-auto">
              Your issued documents will appear here. Please contact the administrator for any requests.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {documents.map((doc) => (
              <div key={doc._id} className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
                <div>
                    <div className="flex items-start justify-between mb-4 gap-3">
                        <div className="h-11 w-11 bg-primary-50 text-primary-600 rounded-xl flex items-center justify-center shrink-0">
                            <FiFileText size={20} />
                        </div>
                        <span className="px-2.5 py-1 bg-primary-50 text-primary-700 text-[10px] font-black uppercase tracking-widest rounded-full">
                            Official
                        </span>
                    </div>
                    <h4 className="text-base sm:text-lg font-black text-slate-800 mb-1 uppercase tracking-tight break-words">
                        {doc.templateName}
                    </h4>
                    <p className="text-xs text-slate-400 font-bold mb-4 uppercase tracking-widest">
                        Issued on {format(new Date(doc.date), 'dd MMM yyyy')}
                    </p>
                </div>

                <div className="flex items-center gap-3 mt-2">
                    <a 
                        href={getFileUrl(doc.documentUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full flex items-center justify-center gap-2 bg-primary-600 hover:bg-primary-700 text-white py-2.5 rounded-xl font-bold transition-all text-sm"
                    >
                        <FiDownload size={16} />
                        Download PDF
                    </a>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-8 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <div className="h-11 w-11 bg-slate-100 rounded-xl flex items-center justify-center text-slate-500 shrink-0">
                    <FiInfo size={20} />
                </div>
                <div>
                    <h5 className="text-base font-black text-slate-800 mb-1">Need to verify a document?</h5>
                    <p className="text-sm text-slate-500 font-medium leading-relaxed">
                        Each authorization letter includes a unique identification code. If you face any issues while downloading or using these documents, please raise a support ticket.
                    </p>
                </div>
            </div>
        </div>
      </div>
    </div>
  );
};

export default MyDocuments;
