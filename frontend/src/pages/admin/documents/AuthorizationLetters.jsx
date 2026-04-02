import React, { useState, useEffect } from "react";
import PageHeader from "../../../components/layout/PageHeader";
import { FiPlus, FiFileText, FiDownload, FiTrash2, FiMail, FiSearch, FiFilter, FiEye, FiEdit, FiClock } from "react-icons/fi";
import { documentService } from "../../../services/documentService";
import { useToast } from "../../../components/ui/toast";
import { format } from "date-fns";
import { Link } from "react-router-dom";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../../../components/ui/alert-dialog";

const AuthorizationLetters = () => {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const toast = useToast();

  const fetchDocuments = async () => {
    try {
      setLoading(true);
      const res = await documentService.getIssuedDocuments();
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

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    try {
      const res = await documentService.deleteIssuedDocument(deleteConfirm._id);
      if (res.success) {
        toast.success("Document deleted successfully");
        fetchDocuments();
        setDeleteConfirm(null);
      }
    } catch (error) {
      toast.error("Failed to delete document");
    }
  };

  const filteredDocuments = documents.filter(doc =>
    doc.agentName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    doc.companyName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    doc.templateName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getFileUrl = (url) => {
    const baseUrl = (import.meta.env.VITE_API_URL || '').replace('/api', '');
    return `${baseUrl}/${url}`;
  };

  const getMailStatusBadge = (status) => {
    switch (status) {
      case 'sent': return <span className="px-2 py-1 text-xs font-bold bg-green-100 text-green-700 rounded-full">Sent ✅</span>;
      case 'pending': return <span className="px-2 py-1 text-xs font-bold bg-yellow-100 text-yellow-700 rounded-full">Pending ⏳</span>;
      case 'failed': return <span className="px-2 py-1 text-xs font-bold bg-red-100 text-red-700 rounded-full">Failed ❌</span>;
      default: return <span className="px-2 py-1 text-xs font-bold bg-gray-100 text-gray-700 rounded-full">N/A</span>;
    }
  };

  return (
    <div className="p-6">
      <PageHeader 
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Authorization Letters' }
        ]}
      />

      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-black text-gray-900 tracking-tight uppercase">Authorization Letter</h1>
          <p className="text-gray-500 text-sm font-medium mt-1">Manage and issue official authorization letter to agents.</p>
        </div>
        <Link 
          to="/documents/authorization-letter/issue"
          className="flex items-center justify-center gap-2 px-8 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-2xl shadow-xl shadow-indigo-100 transition-all active:scale-[0.98] group w-full sm:w-auto"
        >
          <FiPlus size={20} className="group-hover:rotate-90 transition-transform" />
          <span>Issue Authorization</span>
        </Link>
      </div>

      <div className="mt-8 bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        {/* Filters */}
        <div className="p-6 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <FiSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input
              type="text"
              placeholder="Search by agent name, company or template..."
              className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-emerald-500 transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <button className="flex items-center gap-2 px-4 py-3 bg-gray-50 text-gray-600 rounded-2xl font-bold hover:bg-gray-100 transition-all border border-gray-100">
            <FiFilter size={18} />
            Filter
          </button>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/50">
                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Agent Profile</th>
                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Contact Details</th>
                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Document Template</th>
                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Issue Date</th>
                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Mail Status</th>
                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr>
                  <td colSpan="6" className="px-6 py-12 text-center text-gray-400 font-medium">Loading documents...</td>
                </tr>
              ) : filteredDocuments.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-6 py-12 text-center text-gray-400 font-medium">No documents found</td>
                </tr>
              ) : filteredDocuments.map((doc) => (
                <tr key={doc._id} className="hover:bg-gray-50/50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-black">
                        {doc.agentName?.charAt(0)}
                      </div>
                      <div>
                        <p className="font-bold text-gray-900 leading-tight">{doc.agentName}</p>
                        <p className="text-[10px] text-indigo-500 font-black uppercase tracking-tighter mb-0.5">
                          {doc.agentId?.uniqueId || 'N/A'}
                        </p>
                        <p className="text-[11px] text-gray-500 font-medium leading-none">
                          {doc.companyName} • {doc.location}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2 text-[12px] font-bold text-gray-700 bg-gray-50 px-2 py-1 rounded-lg w-fit">
                        <FiMail className="text-indigo-500" size={12} />
                        {doc.agentId?.email || doc.email || 'N/A'}
                      </div>
                      <div className="flex items-center gap-2 text-[12px] font-bold text-gray-700 bg-gray-50 px-2 py-1 rounded-lg w-fit">
                        <FiClock className="text-emerald-500 rotate-90" size={12} />
                        {doc.agentId?.phone || doc.contact || 'N/A'}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2 text-gray-700 font-semibold">
                      <FiFileText className="text-emerald-500" />
                      {doc.templateName}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600 font-bold">
                    {format(new Date(doc.date), 'dd MMM yyyy')}
                  </td>
                  <td className="px-6 py-4">
                    {getMailStatusBadge(doc.mailStatus)}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-end gap-2">
                      <a
                        href={getFileUrl(doc.documentUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                        title="View PDF"
                      >
                        <FiEye size={18} />
                      </a>
                      <Link
                        to={`/documents/authorization-letter/issue?edit=${doc._id}`}
                        className="p-2 text-amber-600 hover:bg-amber-50 rounded-lg transition-all"
                        title="Edit / Re-issue"
                      >
                        <FiEdit size={18} />
                      </Link>
                      <button
                        onClick={() => setDeleteConfirm(doc)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-all"
                        title="Delete"
                      >
                        <FiTrash2 size={18} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation AlertDialog */}
      <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
        <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-black text-gray-900">Are you sure?</AlertDialogTitle>
            <AlertDialogDescription className="text-gray-600 font-medium mt-2">
              This will permanently delete the authorization letter issued to <strong>{deleteConfirm?.agentName}</strong>. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-6 gap-3">
            <AlertDialogCancel className="rounded-2xl border-2 px-6 py-2.5 font-bold text-gray-500 hover:bg-gray-50 transition-all cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700 text-white rounded-2xl px-8 py-2.5 font-black shadow-lg shadow-red-100 transition-all active:scale-[0.98] cursor-pointer"
            >
              Delete Forever
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AuthorizationLetters;
