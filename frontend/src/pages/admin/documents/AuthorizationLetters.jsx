import React, { useState, useEffect } from "react";
import PageHeader from "../../../components/layout/PageHeader";
import { FiPlus, FiFileText, FiDownload, FiTrash2, FiMail, FiSearch, FiFilter, FiEye, FiEdit, FiClock } from "react-icons/fi";
import { documentService } from "../../../services/documentService";
import { useToast } from "../../../components/ui/toast";
import Pagination from "../../../components/common/Pagination";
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

const cleanNamePart = (value) => {
  const normalized = String(value || '').trim();
  return normalized.toLowerCase() === 'n/a' ? '' : normalized;
};

const getDisplayName = (doc) => {
  const fullName = cleanNamePart(doc?.agentName);
  if (fullName) {
    return fullName
      .replace(/\s+N\/A$/i, '')
      .replace(/^N\/A\s+/i, '')
      .trim();
  }

  const firstName = cleanNamePart(doc?.agentId?.firstName);
  const lastName = cleanNamePart(doc?.agentId?.lastName);
  return `${firstName} ${lastName}`.trim() || 'Agent';
};

const AuthorizationLetters = () => {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const toast = useToast();

  const fetchDocuments = async (page = 1, search = "") => {
    try {
      setLoading(true);
      const res = await documentService.getIssuedDocuments({ 
        page, 
        limit: 20, 
        search: search.trim() 
      });
      if (res.success) {
        setDocuments(res.data);
        if (res.pagination) {
          setPagination(res.pagination);
        } else {
          setPagination({ total: res.data.length, totalPages: 1 });
        }
        setCurrentPage(page);
      }
    } catch {
      toast.error("Failed to fetch documents");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDocuments(1, searchTerm);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    try {
      const res = await documentService.deleteIssuedDocument(deleteConfirm._id);
      if (res.success) {
        toast.success("Document deleted successfully");
        fetchDocuments(currentPage, searchTerm);
        setDeleteConfirm(null);
      }
    } catch {
      toast.error("Failed to delete document");
    }
  };

  // frontend search is no longer needed as we use server-side search
  const displayDocuments = documents;

  const getFileUrl = (url) => {
    const baseUrl = (import.meta.env.VITE_API_URL || '').replace('/api', '');
    return `${baseUrl}/${url}`;
  };

  const getMailStatusBadge = (status) => {
    switch (status) {
      case 'sent': return <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">Sent</span>;
      case 'pending': return <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-yellow-100 text-yellow-800">Pending</span>;
      case 'failed': return <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">Failed</span>;
      default: return <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-gray-100 text-gray-800">N/A</span>;
    }
  };

  return (
    <div className="p-4 sm:p-6 w-full">
      <PageHeader 
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Authorization Letters' }
        ]}
      />

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Authorization Letters</h1>
          <p className="text-gray-500 text-sm mt-1">Manage and issue official authorization letters to agents.</p>
        </div>
        <Link 
          to="/documents/authorization-letter/issue"
          className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-colors"
        >
          <FiPlus size={16} />
          <span>Issue Authorization</span>
        </Link>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        {/* Filters */}
        <div className="p-4 border-b border-gray-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="relative w-full sm:w-64 max-w-full">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input
              type="text"
              placeholder="Search documents..."
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Agent Details</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Template</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Issue Date</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Mail Status</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan="6" className="px-6 py-8 text-center text-gray-500 text-sm">Loading documents...</td>
                </tr>
              ) : displayDocuments.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-6 py-8 text-center text-gray-500 text-sm">No documents found</td>
                </tr>
              ) : displayDocuments.map((doc) => (
                <tr key={doc._id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{getDisplayName(doc)}</div>
                    <div className="text-sm text-gray-500">{doc.agentId?.uniqueId || 'N/A'}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">{doc.agentId?.email || doc.email || 'N/A'}</div>
                    <div className="text-sm text-gray-500">{doc.agentId?.phone || doc.contact || 'N/A'}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900 flex items-center gap-2">
                      <FiFileText className="text-gray-400" />
                      {doc.templateName}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">
                      {format(new Date(doc.date), 'dd MMM yyyy')}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {getMailStatusBadge(doc.mailStatus)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <div className="flex items-center justify-end gap-3">
                      <a
                        href={getFileUrl(doc.documentUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:text-blue-800"
                        title="View PDF"
                      >
                        <FiEye size={16} />
                      </a>
                      <Link
                        to={`/documents/authorization-letter/issue?edit=${doc._id}`}
                        className="text-yellow-600 hover:text-yellow-800"
                        title="Edit / Re-issue"
                      >
                        <FiEdit size={16} />
                      </Link>
                      <button
                        onClick={() => setDeleteConfirm(doc)}
                        className="text-red-600 hover:text-red-800"
                        title="Delete"
                      >
                        <FiTrash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pagination.totalPages > 1 && (
          <Pagination
            currentPage={currentPage}
            totalPages={pagination.totalPages}
            totalItems={pagination.total}
            itemsPerPage={20}
            onPageChange={(p) => fetchDocuments(p, searchTerm)}
          />
        )}
      </div>

      {/* Delete Confirmation AlertDialog */}
      <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
        <AlertDialogContent className="rounded-lg border-gray-200">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-gray-900">Confirm Deletion</AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-gray-500 mt-2">
              Are you sure you want to delete the authorization letter issued to <strong>{getDisplayName(deleteConfirm)}</strong>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2">
            <AlertDialogCancel className="rounded-lg px-4 py-2 text-sm font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700 text-white rounded-lg px-4 py-2 text-sm font-medium cursor-pointer transition-colors"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AuthorizationLetters;
