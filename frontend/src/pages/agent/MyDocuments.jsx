import React, { useState, useEffect } from "react";
import PageHeader from "../../components/layout/PageHeader";
import { FiFileText, FiDownload, FiInfo } from "react-icons/fi";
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
    <div className="p-6">
      <PageHeader 
        title="My Documents" 
        subtitle="View and download your official authorization letters and certificates"
      />

      <div className="mt-8 max-w-5xl">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2].map(i => (
              <div key={i} className="h-48 bg-white rounded-3xl animate-pulse shadow-sm border border-gray-100"></div>
            ))}
          </div>
        ) : documents.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-gray-100 shadow-sm">
            <div className="h-20 w-20 bg-emerald-50 text-emerald-600 rounded-3xl flex items-center justify-center mx-auto mb-6">
              <FiFileText size={40} />
            </div>
            <h3 className="text-2xl font-black text-gray-900 mb-2">No documents found</h3>
            <p className="text-gray-500 font-medium max-w-md mx-auto">
              Your issued documents will appear here. Please contact the administrator for any requests.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {documents.map((doc) => (
              <div key={doc._id} className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm hover:shadow-xl hover:shadow-emerald-500/5 transition-all group flex flex-col justify-between">
                <div>
                    <div className="flex items-start justify-between mb-4">
                        <div className="h-14 w-14 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-all shadow-inner">
                            <FiFileText size={28} />
                        </div>
                        <span className="px-3 py-1 bg-emerald-50 text-emerald-600 text-xs font-black uppercase tracking-widest rounded-full">
                            Official
                        </span>
                    </div>
                    <h4 className="text-xl font-black text-gray-900 mb-1 group-hover:text-emerald-600 transition-colors uppercase tracking-tight">
                        {doc.templateName}
                    </h4>
                    <p className="text-sm text-gray-400 font-bold mb-4 uppercase tracking-widest">
                        Issued on {format(new Date(doc.date), 'dd MMM yyyy')}
                    </p>
                </div>

                <div className="flex items-center gap-3 mt-6">
                    <a 
                        href={getFileUrl(doc.documentUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white py-3 rounded-2xl font-black transition-all shadow-lg shadow-emerald-100"
                    >
                        <FiDownload size={20} />
                        Download PDF
                    </a>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-12 bg-gray-900 rounded-3xl p-8 text-white relative overflow-hidden">
            <div className="relative z-10 flex flex-col md:flex-row items-center gap-6">
                <div className="h-16 w-16 bg-white/10 rounded-2xl flex items-center justify-center text-emerald-400 shrink-0">
                    <FiInfo size={32} />
                </div>
                <div>
                    <h5 className="text-xl font-black mb-1">Verifying your documents?</h5>
                    <p className="text-gray-400 font-medium leading-relaxed">
                        Each authorization letter includes a unique identification code. If you face any issues while downloading or using these documents, please raise a support ticket.
                    </p>
                </div>
            </div>
            {/* Background pattern */}
            <div className="absolute top-0 right-0 h-full w-1/2 opacity-10 pointer-events-none">
                <div className="h-full w-full bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white via-transparent to-transparent scale-150"></div>
            </div>
        </div>
      </div>
    </div>
  );
};

export default MyDocuments;
