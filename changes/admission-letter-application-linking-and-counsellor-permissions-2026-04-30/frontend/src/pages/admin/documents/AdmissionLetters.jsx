import React, { useState, useEffect } from "react";
import PageHeader from "../../../components/layout/PageHeader";
import { 
  Plus, FileText, Download, Trash2, Mail, Search, Filter, Eye, Edit, 
  ExternalLink, RefreshCw, Check, MapPin, User, ChevronRight, X, Shield
} from "lucide-react";
import { documentService } from "../../../services/documentService";
import { agentService } from "../../../services/agentService";
import { useToast } from "../../../components/ui/toast";
import Pagination from "../../../components/common/Pagination";
import { format } from "date-fns";
import { Link, useNavigate } from "react-router-dom";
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

const AdmissionLetters = () => {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  // Filter State
  const [draftFilters, setDraftFilters] = useState({
    country: "",
    state: "",
    city: "",
    agentId: ""
  });

  const [appliedFilters, setAppliedFilters] = useState({
    country: "",
    state: "",
    city: "",
    agentId: ""
  });

  const [locations, setLocations] = useState({ countries: [], states: [], cities: [] });
  const [agents, setAgents] = useState([]);

  const toast = useToast();
  const navigate = useNavigate();

  // 1. Fetch Locations (Cascading)
  useEffect(() => {
    const fetchLocations = async () => {
      try {
        const res = await agentService.getUniqueLocations({
          country: draftFilters.country,
          state: draftFilters.state
        });
        if (res?.success) {
          setLocations(res.data);
        }
      } catch (err) {
        console.error('Failed to fetch agent locations', err);
      }
    };
    fetchLocations();
  }, [draftFilters.country, draftFilters.state]);

  // 2. Fetch Agents (Based on Locations)
  useEffect(() => {
    const fetchAgents = async () => {
      try {
        const params = {
          country: draftFilters.country,
          state: draftFilters.state,
          city: draftFilters.city,
          status: 'approved',
          limit: 1000
        };
        const res = await agentService.getAgents(params);
        if (res?.success) {
          setAgents(res.data || []);
        }
      } catch (err) {
        console.error('Failed to fetch agents', err);
      }
    };
    fetchAgents();
  }, [draftFilters.country, draftFilters.state, draftFilters.city]);

  const fetchDocuments = async (page = 1) => {
    try {
      setLoading(true);
      const params = {
        agent_id: appliedFilters.agentId,
        country: appliedFilters.country,
        state: appliedFilters.state,
        city: appliedFilters.city,
        search: searchTerm.trim(),
        page,
        limit: 20
      };
      
      const res = await documentService.getIssuedAdmissionLetters(params);
      if (res.success) {
        setDocuments(res.data);
        if (res.pagination) {
          setPagination(res.pagination);
        } else {
          setPagination({ total: res.data.length, totalPages: 1 });
        }
        setCurrentPage(page);
      }
    } catch (error) {
      toast.error("Failed to fetch admission letters");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments(1);
  }, [appliedFilters]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDocuments(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const handleDraftFilterChange = (key, value) => {
    setDraftFilters(prev => {
      const updated = { ...prev, [key]: value };
      if (key === 'country') { updated.state = ''; updated.city = ''; }
      if (key === 'state') { updated.city = ''; }
      return updated;
    });
  };

  const handleApplyFilters = () => {
    setAppliedFilters({ ...draftFilters });
    toast.success("Filters applied");
  };

  const handleResetFilters = () => {
    const empty = { country: "", state: "", city: "", agentId: "" };
    setDraftFilters(empty);
    setAppliedFilters(empty);
    toast.success("Filters reset");
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    try {
      const res = await documentService.deleteIssuedAdmissionLetter(deleteConfirm._id);
      if (res.success) {
        toast.success("Admission letter deleted successfully");
        fetchDocuments(currentPage);
        setDeleteConfirm(null);
      }
    } catch (error) {
      toast.error("Failed to delete admission letter");
    }
  };

  // front-end filter no longer needed as we use server-side search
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
          { label: 'Admission Letters' }
        ]}
      />

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Admission Letters</h1>
        </div>
        <button
          onClick={() => navigate('/documents/Admision-Letter/issue')}
          className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-colors"
        >
          <Plus size={16} />
          <span>Issue New Letter</span>
        </button>
      </div>

      {/* Advanced Filter Bar */}
      <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm mb-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
                <Filter size={16} className="text-gray-500" />
                <h2 className="text-sm font-semibold text-gray-800">Advanced Filters</h2>
            </div>
            {/* Scoped Badge */}
            {Boolean(appliedFilters.country || appliedFilters.agentId) && (
              <span className="px-2 inline-flex text-xs leading-5 font-medium rounded-full bg-blue-100 text-blue-800 self-start sm:self-auto">
                Filters Active
              </span>
            )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-white">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Country</label>
            <select
              value={draftFilters.country}
              onChange={(e) => handleDraftFilterChange('country', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
            >
              <option value="">All Countries</option>
              {locations.countries.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
            <select
              value={draftFilters.state}
              onChange={(e) => handleDraftFilterChange('state', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
            >
              <option value="">All States</option>
              {locations.states.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
            <select
              value={draftFilters.city}
              onChange={(e) => handleDraftFilterChange('city', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
            >
              <option value="">All Cities</option>
              {locations.cities.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1 text-nowrap">Recruitment Partner</label>
            <select
              value={draftFilters.agentId}
              onChange={(e) => handleDraftFilterChange('agentId', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
            >
              <option value="">All Agents</option>
              {agents.map(a => (
                <option key={a._id} value={a._id}>
                    {a.companyName || `${a.firstName} ${a.lastName}`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2 pt-2">
          <button
            onClick={handleResetFilters}
            className="w-full sm:w-auto px-4 py-2 border border-gray-300 hover:bg-gray-50 text-gray-700 font-medium rounded-lg transition-colors text-sm flex items-center justify-center gap-2"
          >
            <X size={14} />
            Reset
          </button>
          <button
            onClick={handleApplyFilters}
            className="w-full sm:w-auto px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors text-sm flex items-center justify-center gap-2"
          >
            <Check size={14} />
            Apply
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        {/* Search Area */}
        <div className="p-4 border-b border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input
              type="text"
              placeholder="Search by student, Ref No or template..."
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <button 
                onClick={fetchDocuments}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-white text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition-colors border border-gray-300 text-sm w-full md:w-auto"
            >
                <RefreshCw size={14} />
                Refresh
            </button>
          </div>
        </div>

        {/* Table Container */}
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">S.No</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Student Details</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Application</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Passport No</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Ref No</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Issue Date</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200 text-sm">
              {loading ? (
                <tr>
                  <td colSpan="8" className="px-6 py-8 text-center text-gray-500 font-medium">Loading admission letters...</td>
                </tr>
              ) : displayDocuments.length === 0 ? (
                <tr>
                  <td colSpan="8" className="px-6 py-8 text-center text-gray-500 font-medium whitespace-nowrap">No admission letters found</td>
                </tr>
              ) : displayDocuments.map((doc, index) => (
                <tr key={doc._id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap text-gray-500">
                    {String(index + 1).padStart(2, '0')}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{doc.studentName}</div>
                    <div className="text-xs text-gray-500">{doc.studentId?.uniqueId || 'N/A'}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {doc.applicationId ? (
                      <div className="flex flex-col">
                        <span className="text-xs font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md w-fit border border-blue-100 mb-1">
                          {doc.applicationId.applicationNo}
                        </span>
                        <div className="text-[11px] font-bold text-gray-800 leading-tight">
                          {doc.applicationId.programSnapshot?.programName}
                        </div>
                        <div className="text-[10px] text-gray-500 font-medium">
                          {doc.applicationId.programSnapshot?.universityName}
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-gray-400 italic">No application linked</span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-700">{doc.studentId?.email || 'N/A'}</div>
                    <div className="text-xs text-gray-500">{doc.studentId?.phone || 'N/A'}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                    {doc.passportNo || 'N/A'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    <div className="flex items-center gap-1.5">
                      <FileText size={14} className="text-blue-500" />
                      {doc.hexNo}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                    {format(new Date(doc.date), 'dd MMM yyyy')}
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
                            <Eye size={16} />
                        </a>
                        <Link
                            to={`/documents/Admision-Letter/issue?edit=${doc._id}`}
                            className="text-yellow-600 hover:text-yellow-800"
                            title="Edit / Re-issue"
                        >
                            <Edit size={16} />
                        </Link>
                        <button
                            onClick={() => setDeleteConfirm(doc)}
                            className="text-red-600 hover:text-red-800"
                            title="Delete"
                        >
                            <Trash2 size={16} />
                        </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pagination.totalPages > 1 && (
          <div className="p-4 border-t border-gray-200">
            <Pagination
              currentPage={currentPage}
              totalPages={pagination.totalPages}
              totalItems={pagination.total}
              itemsPerPage={20}
              onPageChange={(p) => fetchDocuments(p)}
            />
          </div>
        )}
      </div>

      {/* Delete Confirmation AlertDialog */}
      <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
        <AlertDialogContent className="rounded-lg border-gray-200">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-gray-900">Confirm Deletion</AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-gray-500 mt-2">
              Are you sure you want to delete the admission letter issued to <strong>{deleteConfirm?.studentName}</strong>? This action cannot be undone.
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

export default AdmissionLetters;
