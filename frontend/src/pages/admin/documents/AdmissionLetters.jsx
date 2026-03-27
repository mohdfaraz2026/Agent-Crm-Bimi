import React, { useState, useEffect } from "react";
import PageHeader from "../../../components/layout/PageHeader";
import { 
  Plus, FileText, Download, Trash2, Mail, Search, Filter, Eye, Edit, 
  ExternalLink, RefreshCw, Check, MapPin, User, ChevronRight, X, Shield
} from "lucide-react";
import { documentService } from "../../../services/documentService";
import { agentService } from "../../../services/agentService";
import { useToast } from "../../../components/ui/toast";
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

  const fetchDocuments = async () => {
    try {
      setLoading(true);
      const params = {
        agent_id: appliedFilters.agentId,
        country: appliedFilters.country,
        state: appliedFilters.state,
        city: appliedFilters.city
      };
      
      const res = await documentService.getIssuedAdmissionLetters(params);
      if (res.success) {
        setDocuments(res.data);
      }
    } catch (error) {
      toast.error("Failed to fetch admission letters");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [appliedFilters]);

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
        fetchDocuments();
        setDeleteConfirm(null);
      }
    } catch (error) {
      toast.error("Failed to delete admission letter");
    }
  };

  const filteredDocuments = documents.filter(doc =>
    doc.studentName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    doc.hexNo?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    doc.templateName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getFileUrl = (url) => {
    const baseUrl = (import.meta.env.VITE_API_URL || '').replace('/api', '');
    return `${baseUrl}/${url}`;
  };

  const getMailStatusBadge = (status) => {
    switch (status) {
      case 'sent': return <span className="px-2.5 py-1 text-[10px] font-bold bg-green-50 text-green-700 rounded-full border border-green-100 uppercase tracking-tighter">Sent</span>;
      case 'pending': return <span className="px-2.5 py-1 text-[10px] font-bold bg-yellow-50 text-yellow-700 rounded-full border border-yellow-100 uppercase tracking-tighter">Pending</span>;
      case 'failed': return <span className="px-2.5 py-1 text-[10px] font-bold bg-red-50 text-red-700 rounded-full border border-red-100 uppercase tracking-tighter">Failed</span>;
      default: return <span className="px-2.5 py-1 text-[10px] font-bold bg-gray-50 text-gray-700 rounded-full border border-gray-100 uppercase tracking-tighter">N/A</span>;
    }
  };

  return (
    <div className="p-6">
      <PageHeader 
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Admission Letters' }
        ]}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Admission Letters</h1>
        <button
          onClick={() => navigate('/documents/Admision-Letter/issue')}
          className="flex items-center justify-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl transition duration-200 cursor-pointer shadow-lg shadow-blue-100 w-full sm:w-auto text-sm sm:text-base"
        >
          <Plus size={18} />
          <span>Issue New Letter</span>
        </button>
      </div>

      {/* Advanced Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm mb-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
                <Filter size={18} className="text-blue-600" />
                <h2 className="text-lg font-semibold text-gray-900">Advanced Filters</h2>
            </div>
            {/* Scoped Badge */}
            {Boolean(appliedFilters.country || appliedFilters.agentId) && (
              <span className="px-2.5 py-1 text-[10px] font-bold bg-blue-50 text-blue-600 border border-blue-100 rounded-lg uppercase tracking-widest self-start sm:self-auto">
                Filters Active
              </span>
            )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-3 bg-gray-50/50 rounded-lg border border-gray-100/50">
          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-widest">Country</label>
            <select
              value={draftFilters.country}
              onChange={(e) => handleDraftFilterChange('country', e.target.value)}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
            >
              <option value="">All Countries</option>
              {locations.countries.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-widest">State</label>
            <select
              value={draftFilters.state}
              onChange={(e) => handleDraftFilterChange('state', e.target.value)}
              disabled={!draftFilters.country}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700 disabled:opacity-50"
            >
              <option value="">All States</option>
              {locations.states.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-widest">City</label>
            <select
              value={draftFilters.city}
              onChange={(e) => handleDraftFilterChange('city', e.target.value)}
              disabled={!draftFilters.state}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700 disabled:opacity-50"
            >
              <option value="">All Cities</option>
              {locations.cities.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-widest text-nowrap">Recruitment Partner</label>
            <select
              value={draftFilters.agentId}
              onChange={(e) => handleDraftFilterChange('agentId', e.target.value)}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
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

        <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-3 pt-2">
          <button
            onClick={handleResetFilters}
            className="w-full sm:w-auto px-4 py-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-bold rounded-lg transition-all text-xs flex items-center justify-center gap-2"
          >
            <X size={14} />
            Reset Filters
          </button>
          <button
            onClick={handleApplyFilters}
            className="w-full sm:w-auto px-8 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-all text-xs flex items-center justify-center gap-2 shadow-md shadow-blue-100"
          >
            <Check size={14} />
            Apply Filters
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        {/* Search Area */}
        <div className="p-4 border-b border-gray-100 bg-gray-50/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input
              type="text"
              placeholder="Search by student, Ref No or template..."
              className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <button 
                onClick={fetchDocuments}
                className="flex items-center gap-2 px-4 py-2 bg-white text-gray-600 rounded-lg font-bold hover:bg-gray-50 transition-all border border-gray-200 text-sm"
            >
                <RefreshCw size={14} />
                Refresh
            </button>
          </div>
        </div>

        {/* Table Container with Horizontal Scroll */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] divide-y divide-gray-200">
            <thead className="bg-gray-50 sticky top-0 z-10">
              <tr>
                <th className="px-6 py-3 text-left text-[11px] font-bold text-gray-400 uppercase tracking-widest">S.No</th>
                <th className="px-6 py-3 text-left text-[11px] font-bold text-gray-400 uppercase tracking-widest">Student Details</th>
                <th className="px-6 py-3 text-left text-[11px] font-bold text-gray-400 uppercase tracking-widest">Contact</th>
                <th className="px-6 py-3 text-left text-[11px] font-bold text-gray-400 uppercase tracking-widest text-nowrap">Passport No</th>
                <th className="px-6 py-3 text-left text-[11px] font-bold text-gray-400 uppercase tracking-widest text-nowrap">Ref No</th>
                <th className="px-6 py-3 text-left text-[11px] font-bold text-gray-400 uppercase tracking-widest text-nowrap">Issue Date</th>
                <th className="px-6 py-3 text-left text-[11px] font-bold text-gray-400 uppercase tracking-widest text-center">Status</th>
                <th className="px-6 py-3 text-right text-[11px] font-bold text-gray-400 uppercase tracking-widest font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200 text-[14px]">
              {loading ? (
                <tr>
                  <td colSpan="8" className="px-6 py-12 text-center text-gray-400 font-medium animate-pulse uppercase text-[10px] tracking-widest font-bold">Loading admission letters...</td>
                </tr>
              ) : filteredDocuments.length === 0 ? (
                <tr>
                  <td colSpan="8" className="px-6 py-12 text-center text-gray-400 font-medium uppercase text-[10px] tracking-widest font-bold">No admission letters found</td>
                </tr>
              ) : filteredDocuments.map((doc, index) => (
                <tr key={doc._id} className="hover:bg-gray-50 transition-colors group">
                  <td className="px-6 py-4 whitespace-nowrap font-bold text-gray-400">
                    {String(index + 1).padStart(2, '0')}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex flex-col">
                        <span className="text-[10px] font-bold text-blue-600 uppercase tracking-widest mb-0.5">
                            {doc.studentId?.uniqueId || 'N/A'}
                        </span>
                        <span className="font-bold text-gray-900 leading-tight">
                            {doc.studentName}
                        </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5 text-gray-600 font-medium">
                            <Mail size={12} className="text-gray-400" /> {doc.studentId?.email || 'N/A'}
                        </div>
                        <div className="text-[12px] text-gray-400 font-medium ml-[18px]">
                            {doc.studentId?.phone || 'N/A'}
                        </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-2 text-gray-700 font-bold bg-gray-50 px-3 py-1 rounded-lg border border-gray-100 w-fit">
                        <Shield size={14} className="text-blue-500" />
                        {doc.passportNo || 'N/A'}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-2 text-gray-700 font-bold bg-blue-50/50 text-blue-700 px-3 py-1 rounded-lg border border-blue-100/50 w-fit">
                      <FileText size={14} />
                      {doc.hexNo}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-600 font-bold">
                    {format(new Date(doc.date), 'dd MMM yyyy')}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-center">
                    {getMailStatusBadge(doc.mailStatus)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right font-medium">
                    <div className="flex items-center justify-end gap-2 text-[14px]">
                        <a
                            href={getFileUrl(doc.documentUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 text-blue-600 hover:bg-blue-600 hover:text-white rounded-lg transition-all shadow-sm hover:shadow-blue-100"
                            title="View PDF"
                        >
                            <Eye size={18} />
                        </a>
                        <button
                            onClick={() => setDeleteConfirm(doc)}
                            className="p-2 text-red-600 hover:bg-red-600 hover:text-white rounded-lg transition-all shadow-sm hover:shadow-red-100"
                            title="Delete"
                        >
                            <Trash2 size={18} />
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
        <AlertDialogContent className="rounded-xl border border-gray-100 shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-bold text-gray-900">Are you sure?</AlertDialogTitle>
            <AlertDialogDescription className="text-gray-500 font-medium mt-2">
              This will permanently delete the admission letter issued to <strong>{deleteConfirm?.studentName}</strong>. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-6 gap-3">
            <AlertDialogCancel className="rounded-lg border px-6 py-2.5 font-bold text-gray-500 hover:bg-gray-50 transition-all cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700 text-white rounded-lg px-8 py-2.5 font-bold shadow-lg shadow-red-100 transition-all active:scale-[0.98] cursor-pointer"
            >
              Delete Permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdmissionLetters;
