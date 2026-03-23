import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import agentService from '../../services/agentService';
import externalSearchService from '../../services/externalSearchService';
import { getFullUrl } from '../../utils/helpers';
import {
  Building, Globe, Check, Save, Loader2, Shield, Search, Star, ShieldAlert, ShieldCheck, Plus, ChevronRight, MapPin, Mail, Phone, Lock, Unlock, Settings, UploadCloud, Download, BarChart3, RefreshCw, ExternalLink, Filter, AlertTriangle
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../../components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../components/ui/dialog';
import { useToast } from '../../components/ui/toast';

const BULK_EMAIL_PROGRESS_STORAGE_KEY = 'agents-bulk-last-email-job-id';

const normalizeDocumentKey = (value = '') =>
  String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const getAuthorizationLetterPath = (agent) => {
  if (typeof agent?.authorizationLetterUrl === 'string' && agent.authorizationLetterUrl.trim()) {
    return agent.authorizationLetterUrl.trim();
  }

  const docs = agent?.documents;
  if (!docs) return '';

  const entries = typeof docs.get === 'function'
    ? Array.from(docs.entries())
    : Object.entries(docs || {});

  for (const [key, value] of entries) {
    if (typeof value !== 'string' || !value.trim()) continue;
    const normalizedKey = normalizeDocumentKey(key);
    if (normalizedKey === 'authorization_letter' || normalizedKey === 'authorisation_letter') {
      return value.trim();
    }
  }

  return '';
};

const AgentList = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('add'); // 'add' or 'edit'
  const [currentAgent, setCurrentAgent] = useState(null);
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    password: '',
    phone: '',
    company_name: '',
    company_type: '',
    city: '',
    state: '',
    country: 'India',
    status: 'active',
  });
  const [formError, setFormError] = useState('');
  const [formLoading, setFormLoading] = useState(false);

  // Bulk Upload Modal State
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkFile, setBulkFile] = useState(null);
  const [bulkIntervalMinutes, setBulkIntervalMinutes] = useState(2);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkError, setBulkError] = useState('');
  const [bulkResult, setBulkResult] = useState(null);
  const [bulkEmailJobId, setBulkEmailJobId] = useState(null);
  const [isBulkProgressModalOpen, setIsBulkProgressModalOpen] = useState(false);
  const [bulkProgressLoading, setBulkProgressLoading] = useState(false);
  const [bulkProgressError, setBulkProgressError] = useState('');
  const [bulkProgressData, setBulkProgressData] = useState(null);

  // Delete confirmation state
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  // Permissions Confirmation State
  const [permissionConfirm, setPermissionConfirm] = useState(null);

  // Filter state
  const [filterInputs, setFilterInputs] = useState({
    search: '',
    country: '',
    state: '',
    city: ''
  });
  const [appliedFilters, setAppliedFilters] = useState({
    search: '',
    country: '',
    state: '',
    city: ''
  });
  const [statusFilter, setStatusFilter] = useState('approved');

  const [locations, setLocations] = useState({ countries: [], states: [], cities: [] });

  useEffect(() => {
    const fetchLocations = async () => {
      try {
        const res = await agentService.getUniqueLocations({
          country: filterInputs.country,
          state: filterInputs.state
        });
        if (res?.success) {
          setLocations(res.data);
        }
      } catch (err) {
        console.error('Failed to fetch agent locations', err);
      }
    };
    fetchLocations();
  }, [filterInputs.country, filterInputs.state]);

  const handleCountryChange = (e) => {
    const value = e.target.value;
    setFilterInputs({
      ...filterInputs,
      country: value,
      state: '',
      city: ''
    });
  };

  const handleStateChange = (e) => {
    const value = e.target.value;
    setFilterInputs({
      ...filterInputs,
      state: value,
      city: ''
    });
  };

  const fetchAgents = async (page = 1) => {
    try {
      setLoading(true);
      const data = await agentService.getAgents({
        page,
        limit: pagination.limit,
        search: appliedFilters.search,
        country: appliedFilters.country,
        state: appliedFilters.state,
        city: appliedFilters.city,
        status: statusFilter === 'all' ? '' : statusFilter,
      });
      setAgents(data.data || []);
      setPagination({
        ...pagination,
        page: data.pagination?.page || page,
        total: data.pagination?.total || 0,
        totalPages: data.pagination?.totalPages || 0,
      });
      setError(null);
    } catch (err) {
      setError('Failed to fetch agents');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchBulkUploadProgress = async (jobId = bulkEmailJobId, silent = false) => {
    if (!jobId) return;

    if (!silent) {
      setBulkProgressLoading(true);
      setBulkProgressError('');
    }

    try {
      const resp = await agentService.getBulkUploadProgress(jobId);
      setBulkProgressData(resp.data || null);
      setBulkProgressError('');
    } catch (err) {
      setBulkProgressError(err.response?.data?.message || 'Failed to fetch bulk email progress');
    } finally {
      if (!silent) {
        setBulkProgressLoading(false);
      }
    }
  };

  const handleApplyFilter = () => {
    setAppliedFilters({ ...filterInputs });
  };

  const handleResetFilter = () => {
    const emptyFilters = { search: '', country: '', state: '', city: '' };
    setFilterInputs(emptyFilters);
    setAppliedFilters(emptyFilters);
  };

  useEffect(() => {
    fetchAgents(1);
  }, [appliedFilters, statusFilter]);

  useEffect(() => {
    try {
      const savedJobId = localStorage.getItem(BULK_EMAIL_PROGRESS_STORAGE_KEY);
      if (savedJobId) {
        setBulkEmailJobId(savedJobId);
      }
    } catch (err) {
      console.error('Unable to restore last bulk email progress job id', err);
    }
  }, []);

  useEffect(() => {
    if (!bulkEmailJobId) return undefined;

    fetchBulkUploadProgress(bulkEmailJobId);
    const pollTimer = setInterval(() => {
      fetchBulkUploadProgress(bulkEmailJobId, true);
    }, 5000);

    return () => clearInterval(pollTimer);
  }, [bulkEmailJobId]);

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.totalPages) {
      fetchAgents(newPage);
    }
  };

  const openAddModal = () => {
    setModalMode('add');
    setCurrentAgent(null);
    setFormData({
      first_name: '',
      last_name: '',
      email: '',
      password: '',
      phone: '',
      company_name: '',
      company_type: '',
      city: '',
      state: '',
      country: 'India',
      status: 'active',
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (agent) => {
    setModalMode('edit');
    setCurrentAgent(agent);
    setFormData({
      first_name: agent.first_name || '',
      last_name: agent.last_name || '',
      email: agent.email || '',
      phone: agent.phone || '',
      company_name: agent.company_name || '',
      company_type: agent.company_type || '',
      city: agent.city || '',
      state: agent.state || '',
      country: agent.country || 'India',
      status: agent.status || 'active',
      // Password is intentionally left blank for security
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setCurrentAgent(null);
    setFormData({
      first_name: '',
      last_name: '',
      email: '',
      password: '',
      phone: '',
      company_name: '',
      company_type: '',
      city: '',
      state: '',
      country: 'India',
      status: 'active',
    });
    setFormError('');
  };

  const handleFormChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormLoading(true);

    try {
      if (modalMode === 'add') {
        await agentService.createAgent(formData);
        toast.success('Agent created successfully');
      } else {
        await agentService.updateAgent(currentAgent._id, formData);
        toast.success('Agent updated successfully');
      }
      closeModal();
      fetchAgents(pagination.page);
    } catch (err) {
      const errorMessage = err.response?.data?.message || 'Operation failed';
      setFormError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setFormLoading(false);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const blob = await agentService.downloadTemplate();
      const url = window.URL.createObjectURL(new Blob([blob]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'Agents_Bulk_Upload_Template.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      toast.error('Failed to download template');
    }
  };

  const handleBulkFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setBulkFile(e.target.files[0]);
      setBulkError('');
      setBulkResult(null);
    }
  };

  const handleBulkSubmit = async (e) => {
    e.preventDefault();
    if (!bulkFile) {
      setBulkError('Please select a file to upload');
      return;
    }

    const parsedInterval = Number.parseInt(bulkIntervalMinutes, 10);
    const normalizedInterval = Number.isFinite(parsedInterval) && parsedInterval > 0 ? parsedInterval : 2;

    setBulkLoading(true);
    setBulkError('');
    setBulkResult(null);

    const formData = new FormData();
    formData.append('file', bulkFile);
    formData.append('intervalMinutes', String(normalizedInterval));

    try {
      const resp = await agentService.bulkUpload(formData);
      setBulkResult(resp.data);
      const latestJobId = resp?.data?.emailJobId || null;
      if (latestJobId) {
        setBulkEmailJobId(latestJobId);
        setBulkProgressData(resp?.data?.emailProgress || null);
        setBulkProgressError('');
        localStorage.setItem(BULK_EMAIL_PROGRESS_STORAGE_KEY, latestJobId);
      }
      toast.success(resp.message || 'Bulk upload completed');
      fetchAgents(1); // Refresh list to show newly added agents
    } catch (err) {
      setBulkError(err.response?.data?.message || 'Failed to process bulk upload file');
    } finally {
      setBulkLoading(false);
    }
  };

  const closeBulkModal = () => {
    setIsBulkModalOpen(false);
    setBulkFile(null);
    setBulkIntervalMinutes(2);
    setBulkError('');
    setBulkResult(null);
  };

  const openBulkProgressModal = () => {
    if (!bulkEmailJobId) return;
    setIsBulkProgressModalOpen(true);
    fetchBulkUploadProgress(bulkEmailJobId);
  };

  const handleTogglePermission = async () => {
    if (!permissionConfirm) return;
    const { id, canLogin, firstName } = permissionConfirm;
    try {
      await agentService.toggleLoginPermission(id, canLogin);
      toast.success(`Login permission ${canLogin ? 'enabled' : 'disabled'} successfully for ${firstName}`);
      setPermissionConfirm(null);
      fetchAgents(pagination.page);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update permission');
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;

    try {
      await agentService.deleteAgent(deleteConfirm._id);
      toast.success(`Agent "${deleteConfirm.companyName}" deleted successfully`);
      setDeleteConfirm(null);
      fetchAgents(pagination.page);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete agent');
      setDeleteConfirm(null);
    }
  };

  if (loading && agents.length === 0) {
    return (
      <div className="p-6 flex justify-center items-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Agents List' }
        ]}
      />

      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Agents</h1>
        <div className="flex gap-3">
          <button
            onClick={() => setIsBulkModalOpen(true)}
            className="flex items-center justify-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-xl transition duration-200 cursor-pointer shadow-lg shadow-emerald-100"
          >
            <UploadCloud size={18} />
            <span>Bulk Add Agents</span>
          </button>
          <button
            onClick={() => navigate('/agents/create')}
            className="flex items-center justify-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl transition duration-200 cursor-pointer shadow-lg shadow-blue-100"
          >
            <Plus size={18} />
            <span>Add New Agent</span>
          </button>
        </div>
      </div>


      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
          {error}
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm mb-6 flex flex-col gap-4">
        {/* Top Row: Status (and other metadata if needed) */}
        <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
          <div className="flex items-center gap-2">
            <Filter size={18} className="text-blue-600" />
            <h2 className="text-lg font-semibold text-gray-900">Advanced Filters</h2>
          </div>
          <div className="flex items-center gap-3 w-full md:w-auto">
            <span className="text-sm font-bold text-gray-500 whitespace-nowrap">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-semibold text-gray-700 min-w-[150px]"
            >
              <option value="all">All Status</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="declined">Declined</option>
            </select>
          </div>
        </div>

        {/* Location Filters Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-3 bg-gray-50/50 rounded-lg border border-gray-100/50">
          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">Country</label>
            <select
              value={filterInputs.country}
              onChange={handleCountryChange}
              className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
            >
              <option value="">All Countries</option>
              {locations.countries.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">State</label>
            <select
              value={filterInputs.state}
              onChange={handleStateChange}
              disabled={!filterInputs.country}
              className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <option value="">All States</option>
              {locations.states.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">City</label>
            <select
              value={filterInputs.city}
              onChange={(e) => setFilterInputs({ ...filterInputs, city: e.target.value })}
              disabled={!filterInputs.state}
              className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <option value="">All Cities</option>
              {locations.cities.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        {/* Search Bar Row */}
        <div className="relative group">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <Search className="h-5 w-5 text-gray-400 group-focus-within:text-blue-500 transition-colors" />
          </div>
          <input
            type="text"
            placeholder="Search agents by name, email, company or unique ID..."
            value={filterInputs.search}
            onChange={(e) => setFilterInputs({ ...filterInputs, search: e.target.value })}
            className="block w-full pl-11 pr-32 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all shadow-sm"
          />
          <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
            <span className="text-[10px] font-bold text-gray-400 border border-gray-200 px-1.5 py-0.5 rounded-lg uppercase tracking-tight bg-white">
              {Boolean(filterInputs.country || filterInputs.state || filterInputs.city) ? 'Scoped Search' : 'Global Search'}
            </span>
          </div>
        </div>

        {/* Action Buttons and Info Box */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleApplyFilter}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all text-sm shadow-md shadow-blue-100 cursor-pointer flex items-center gap-2"
            >
              <Check size={16} />
              Apply Filters
            </button>
            <button
              onClick={handleResetFilter}
              className="px-6 py-2.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-bold rounded-xl transition-all text-sm shadow-sm cursor-pointer flex items-center gap-2"
            >
              <RefreshCw size={16} />
              Reset Filters
            </button>
          </div>

          <div className="p-3 bg-blue-50 rounded-xl border border-blue-100 flex items-start text-blue-700 text-xs font-medium">
            <Search size={14} className="mr-2 mt-0.5 shrink-0" />
            <span>
              {Boolean(filterInputs.country || filterInputs.state || filterInputs.city)
                ? 'Search results will be restricted to the selected Country, State, and City.'
                : 'Since no location filters are selected, searching will run across all approved agents globally.'}
            </span>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        {agents.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">Agent ID</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Agent Profile</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider text-center">Permission</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Activity Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Authorization Letter</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {agents.map((agent, index) => {
                  const authorizationLetterPath = getAuthorizationLetterPath(agent);
                  const hasAuthorizationLetter = Boolean(authorizationLetterPath);

                  return (
                  <tr key={agent._id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-blue-600">
                      <span className="text-gray-400 text-xs font-medium">#{(pagination.page - 1) * pagination.limit + index + 1}</span>
                      <div className="font-bold">
                        {agent.uniqueId ? (
                          <Link to={`/agents/view/${agent._id}`} className="text-blue-600 hover:text-blue-800 transition-colors">
                            {agent.uniqueId}
                          </Link>
                        ) : (
                          '-'
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        <div className="text-sm font-bold text-gray-900">
                          {agent.firstName} {agent.lastName}
                        </div>
                        <div className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded w-fit capitalize">
                          {agent.companyName}
                        </div>
                        <div className="flex items-center gap-1 text-[11px] text-gray-500 font-medium">
                          <MapPin size={12} className="text-gray-400" />
                          {agent.city}, {agent.state}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5 text-sm text-gray-700">
                          <Mail size={14} className="text-gray-400" />
                          <span>{agent.email}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-gray-500">
                          <Phone size={14} className="text-gray-400" />
                          <span>{agent.phone}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <button
                        onClick={() => setPermissionConfirm({
                          id: agent._id,
                          canLogin: !(agent.canLogin !== false),
                          firstName: agent.firstName,
                          lastName: agent.lastName
                        })}
                        className={`cursor-pointer p-2 rounded-lg transition-all border ${agent.canLogin === false
                          ? 'bg-red-50 text-red-600 border-red-100 ring-offset-2 focus:ring-2 focus:ring-red-200'
                          : 'bg-green-50 text-green-600 border-green-100 ring-offset-2 focus:ring-2 focus:ring-green-200'
                          }`}
                        title={agent.canLogin === false ? "Enable Login Access" : "Disable Login Access"}
                      >
                        {agent.canLogin === false ? <Lock size={16} /> : <Unlock size={16} />}
                      </button>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-3 py-1 inline-flex text-xs leading-5 font-bold rounded-full border ${agent.activityStatus === 'Active'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
                          : agent.activityStatus === 'Moderate'
                            ? 'bg-amber-50 text-amber-700 border-amber-100'
                            : 'bg-gray-50 text-gray-600 border-gray-100'
                          }`}
                      >
                        {agent.activityStatus || 'Inactive'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-3 py-1 inline-flex text-xs leading-5 font-bold rounded-full border ${hasAuthorizationLetter
                            ? 'bg-blue-50 text-blue-700 border-blue-100'
                            : 'bg-gray-50 text-gray-600 border-gray-100'
                            }`}
                        >
                          {hasAuthorizationLetter ? 'Issued' : 'Not Issued'}
                        </span>
                        {hasAuthorizationLetter && (
                          <a
                            href={getFullUrl(authorizationLetterPath)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:text-blue-800 transition-colors"
                            title="View Authorization Letter"
                          >
                            <ExternalLink size={14} />
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <div className="flex space-x-3">
                        <button
                          onClick={() => navigate(`/agents/view/${agent._id}`)}
                          className="text-green-600 hover:text-green-900 cursor-pointer"
                          title="View Details"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => setDeleteConfirm(agent)}
                          className="text-red-600 hover:text-red-900 cursor-pointer"
                          title="Delete Agent"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                )})}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-12 text-center bg-white">
            <div className="text-gray-300 text-6xl mb-4 flex justify-center">
              <Building size={64} />
            </div>
            <h3 className="text-xl font-semibold text-gray-700 mb-2">No Agents Found</h3>
            <p className="text-gray-500 mb-6 font-medium">
              Start by adding your first agent to the system.
            </p>
            <button
              onClick={() => navigate('/agents/create')}
              className="bg-indigo-600 text-white px-6 py-3 rounded-xl hover:bg-indigo-700 transition-all font-bold shadow-lg shadow-indigo-200"
            >
              Add First Agent
            </button>
          </div>
        )}

        <div className="bg-gray-50 px-4 py-3 border-t border-gray-200 sm:px-6">
          <div className="flex items-center justify-between">
            <div className="text-sm text-gray-700">
              Showing{' '}
              <span className="font-medium">
                {pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}
              </span>{' '}
              to{' '}
              <span className="font-medium">
                {Math.min(pagination.page * pagination.limit, pagination.total)}
              </span>{' '}
              of{' '}
              <span className="font-medium">{pagination.total}</span>{' '}
              results
            </div>
            <div className="flex space-x-2">
              <button
                onClick={() => handlePageChange(pagination.page - 1)}
                disabled={pagination.page === 1}
                className={`px-3 py-1 border border-gray-300 rounded text-sm text-gray-700 ${pagination.page === 1
                  ? 'opacity-50 cursor-not-allowed'
                  : 'hover:bg-gray-50 cursor-pointer'
                  }`}
              >
                Previous
              </button>

              {(() => {
                const pages = [];
                const totalPages = pagination.totalPages;
                const currentPage = pagination.page;

                if (totalPages > 0) {
                  pages.push(
                    <button
                      key={1}
                      onClick={() => handlePageChange(1)}
                      className={`px-3 py-1 border rounded text-sm ${currentPage === 1
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'
                        }`}
                    >
                      1
                    </button>
                  );
                }

                if (currentPage > 3) {
                  pages.push(
                    <span key="ellipsis-1" className="px-2 py-1 text-gray-500">
                      ...
                    </span>
                  );
                }

                for (let i = Math.max(2, currentPage - 1); i <= Math.min(totalPages - 1, currentPage + 1); i++) {
                  pages.push(
                    <button
                      key={i}
                      onClick={() => handlePageChange(i)}
                      className={`px-3 py-1 border rounded text-sm ${currentPage === i
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'
                        }`}
                    >
                      {i}
                    </button>
                  );
                }

                if (currentPage < totalPages - 2) {
                  pages.push(
                    <span key="ellipsis-2" className="px-2 py-1 text-gray-500">
                      ...
                    </span>
                  );
                }

                if (totalPages > 1) {
                  pages.push(
                    <button
                      key={totalPages}
                      onClick={() => handlePageChange(totalPages)}
                      className={`px-3 py-1 border rounded text-sm ${currentPage === totalPages
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'
                        }`}
                    >
                      {totalPages}
                    </button>
                  );
                }

                return pages;
              })()}

              <button
                onClick={() => handlePageChange(pagination.page + 1)}
                disabled={pagination.page === pagination.totalPages}
                className={`px-3 py-1 border border-gray-300 rounded text-sm text-gray-700 ${pagination.page === pagination.totalPages
                  ? 'opacity-50 cursor-not-allowed'
                  : 'hover:bg-gray-50 cursor-pointer'
                  }`}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Agent Form Dialog */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {modalMode === 'add' ? 'Add New Agent' : 'Edit Agent'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit}>
            <div className="space-y-4 py-4">
              {formError && (
                <div className="bg-red-100 border border-red-400 text-red-700 px-3 py-2 rounded text-sm">
                  {formError}
                </div>
              )}

              {/* Personal Information */}
              <div>
                <h3 className="text-sm font-semibold text-gray-800 mb-3">
                  Personal Information
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      First Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="first_name"
                      value={formData.first_name}
                      onChange={handleFormChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Last Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="last_name"
                      value={formData.last_name}
                      onChange={handleFormChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Email <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleFormChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Phone <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="phone"
                      value={formData.phone}
                      onChange={handleFormChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    />
                  </div>

                </div>
              </div>

              {/* Company Information */}
              <div className="border-t pt-4">
                <h3 className="text-sm font-semibold text-gray-800 mb-3">
                  Company Information
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Company Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="company_name"
                      value={formData.company_name}
                      onChange={handleFormChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Company Type <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="company_type"
                      value={formData.company_type}
                      onChange={handleFormChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      City <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="city"
                      value={formData.city}
                      onChange={handleFormChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      State <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="state"
                      value={formData.state}
                      onChange={handleFormChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Country <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="country"
                      value={formData.country}
                      onChange={handleFormChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Status <span className="text-red-500">*</span>
                    </label>
                    <select
                      name="status"
                      value={formData.status}
                      onChange={handleFormChange}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="border-t pt-4">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={formLoading}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm disabled:opacity-50"
              >
                {formLoading ? 'Saving...' : modalMode === 'add' ? 'Create Agent' : 'Update Agent'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bulk Upload Dialog */}
      <Dialog
        open={isBulkModalOpen}
        onOpenChange={(open) => {
          if (open) {
            setIsBulkModalOpen(true);
            return;
          }
          closeBulkModal();
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Bulk Add Agents</DialogTitle>
            <DialogDescription>
              Upload an Excel (.xlsx, .xls) or CSV file containing multiple agents.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleBulkSubmit}>
            <div className="space-y-4 py-4">
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-200">
                <div className="text-sm text-gray-600">
                  <span className="font-semibold text-gray-800">Need the template?</span><br />
                  Download our formatted template file to ensure your data imports correctly.
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-3 py-1.5 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-lg text-sm font-medium flex gap-2 items-center transition"
                >
                  <Download size={14} />
                  Template
                </button>
              </div>

              {bulkError && (
                <div className="bg-red-50 border border-red-200 text-red-600 px-3 py-2 rounded text-sm whitespace-pre-line">
                  {bulkError}
                </div>
              )}

              {bulkResult && (
                <div className="bg-emerald-50 border border-emerald-200 p-5 rounded-xl shadow-sm">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="p-2 bg-emerald-100 text-emerald-700 rounded-lg">
                      <Check size={20} />
                    </div>
                    <h4 className="text-emerald-900 font-bold text-lg">Import Successful</h4>
                  </div>
                  
                  <p className="text-emerald-800 font-semibold mb-2">
                    {bulkResult.validCount || 0} agents have been imported successfully.
                  </p>

                  {bulkResult.skippedCount > 0 && (
                    <div className="mt-3 p-3 bg-amber-50 border border-amber-100 rounded-lg">
                      <p className="text-amber-800 text-sm font-bold flex items-center gap-2">
                        <AlertTriangle size={14} />
                        {bulkResult.skippedCount} row(s) were skipped due to errors.
                      </p>
                      {bulkResult.invalidRows && bulkResult.invalidRows.length > 0 && (
                        <ul className="mt-2 text-xs text-amber-700 list-disc pl-4 space-y-1 max-h-32 overflow-y-auto">
                          {bulkResult.invalidRows.slice(0, 10).map((err, i) => (
                            <li key={i}>Row {err.rowNum}: {err.error}</li>
                          ))}
                          {bulkResult.invalidRows.length > 10 && (
                            <li className="list-none font-bold mt-1">...and {bulkResult.invalidRows.length - 10} more</li>
                          )}
                        </ul>
                      )}
                    </div>
                  )}

                  <div className="mt-4 pt-4 border-t border-emerald-100">
                    <p className="text-emerald-700 text-xs font-medium">
                      Emails are being sent in the background. You can track progress below.
                    </p>
                  </div>
                </div>
              )}

              {!bulkResult && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Select File <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="file"
                    accept=".xlsx, .xls, .csv"
                    onChange={handleBulkFileChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                  />
                  <p className="text-xs text-gray-500 mt-2">
                    Maximum file size: 5MB. Make sure to use the template format.
                  </p>
                </div>
              )}

              {!bulkResult && bulkFile && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Set Interval (Minutes)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={bulkIntervalMinutes}
                    onChange={(e) => {
                      const value = Number.parseInt(e.target.value, 10);
                      if (Number.isNaN(value)) {
                        setBulkIntervalMinutes('');
                        return;
                      }
                      setBulkIntervalMinutes(Math.max(1, value));
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  />
                  <p className="text-xs text-gray-500 mt-2">
                    Default is 2 minutes. Each next email will be sent after this interval.
                  </p>
                </div>
              )}
            </div>

            <DialogFooter className="border-t pt-4">
              <button
                type="button"
                onClick={closeBulkModal}
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 text-sm font-medium"
              >
                Close
              </button>
              {!bulkResult && (
                <button
                  type="submit"
                  disabled={bulkLoading || !bulkFile}
                  className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {bulkLoading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <UploadCloud size={16} />
                      Upload Agents
                    </>
                  )}
                </button>
              )}
            </DialogFooter>
          </form>

          {/* View Email Status link — always shown at bottom of bulk modal */}
          <div className="border-t pt-3">
            <button
              type="button"
              onClick={() => {
                closeBulkModal();
                navigate('/agents/email-status');
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-sm font-semibold transition-colors"
            >
              <BarChart3 size={15} />
              View Bulk Upload Progress
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isBulkProgressModalOpen} onOpenChange={setIsBulkProgressModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Email Delivery Progress</DialogTitle>
            <DialogDescription>
              Track sent, pending, and failed invitation emails for this bulk upload.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {bulkProgressError && (
              <div className="bg-red-50 border border-red-200 text-red-600 px-3 py-2 rounded text-sm">
                {bulkProgressError}
              </div>
            )}

            {bulkProgressLoading && !bulkProgressData && (
              <div className="flex items-center justify-center py-8 text-sm text-gray-600">
                <Loader2 size={18} className="animate-spin mr-2" />
                Loading progress...
              </div>
            )}

            {bulkProgressData && (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-center">
                    <p className="text-xs text-gray-600">Sent</p>
                    <p className="text-lg font-bold text-emerald-700">{bulkProgressData.sentCount}</p>
                  </div>
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-center">
                    <p className="text-xs text-gray-600">Pending</p>
                    <p className="text-lg font-bold text-amber-700">{bulkProgressData.pendingCount}</p>
                  </div>
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-center">
                    <p className="text-xs text-gray-600">Failed</p>
                    <p className="text-lg font-bold text-red-700">{bulkProgressData.failedCount}</p>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-gray-600 mb-1">
                    <span>Total: {bulkProgressData.totalEmails}</span>
                    <span>{bulkProgressData.progressPercent || 0}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${bulkProgressData.progressPercent || 0}%` }}
                    />
                  </div>
                </div>

                <div className="text-xs text-gray-600">
                  <p><span className="font-semibold">Status:</span> {bulkProgressData.status}</p>
                  {bulkProgressData.intervalMinutes && (
                    <p><span className="font-semibold">Interval:</span> {bulkProgressData.intervalMinutes} minute(s)</p>
                  )}
                </div>

                {bulkProgressData.failures?.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-red-700 mb-1">Failed Emails</p>
                    <div className="max-h-36 overflow-y-auto border rounded-md p-2 bg-red-50">
                      {bulkProgressData.failures.map((item, idx) => (
                        <div key={`${item.email}-${idx}`} className="text-xs text-red-700 mb-1">
                          {item.email}: {item.error}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <DialogFooter className="border-t pt-4">
            <button
              type="button"
              onClick={() => fetchBulkUploadProgress(bulkEmailJobId)}
              disabled={!bulkEmailJobId || bulkProgressLoading}
              className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 text-sm font-medium disabled:opacity-50 flex items-center gap-2"
            >
              <RefreshCw size={14} className={bulkProgressLoading ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setIsBulkProgressModalOpen(false)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
            >
              Close
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation AlertDialog */}
      <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the agent{' '}
              <strong>{deleteConfirm?.companyName}</strong> and their associated account. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-500"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Login Permission Confirmation AlertDialog */}
      <AlertDialog open={!!permissionConfirm} onOpenChange={() => setPermissionConfirm(null)}>
        <AlertDialogContent className="bg-white border-none shadow-2xl rounded-2xl p-0 overflow-hidden max-w-md">
          <div className={`h-2 w-full ${permissionConfirm?.canLogin ? 'bg-emerald-500' : 'bg-red-500'}`} />
          <div className="p-6">
            <AlertDialogHeader>
              <div className="flex items-center gap-3 mb-4">
                <div className={`p-2 rounded-xl ${permissionConfirm?.canLogin ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                  {permissionConfirm?.canLogin ? <Unlock size={20} /> : <Lock size={20} />}
                </div>
                <AlertDialogTitle className="text-xl font-bold text-gray-900">
                  {permissionConfirm?.canLogin ? 'Enable Login Access?' : 'Disable Login Access?'}
                </AlertDialogTitle>
              </div>
              <AlertDialogDescription className="text-gray-600 text-sm leading-relaxed">
                Are you sure you want to <strong>{permissionConfirm?.canLogin ? 'enable' : 'disable'}</strong> login access for{' '}
                <span className="text-gray-900 font-bold">{permissionConfirm?.firstName} {permissionConfirm?.lastName}</span>?
                {permissionConfirm?.canLogin === false && (
                  <p className="mt-2 text-red-600 font-medium bg-red-50 p-3 rounded-lg border border-red-100 text-xs">
                    This will immediately prevent the agent from accessing their dashboard.
                  </p>
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="mt-8 gap-3">
              <AlertDialogCancel className="flex-1 py-2.5 rounded-xl border-gray-200 text-gray-500 font-bold hover:bg-gray-50 transition-all">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleTogglePermission}
                className={`flex-1 py-2.5 rounded-xl text-white font-bold transition-all shadow-lg ${permissionConfirm?.canLogin
                  ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-100'
                  : 'bg-red-600 hover:bg-red-700 shadow-red-100'
                  }`}
              >
                Confirm
              </AlertDialogAction>
            </AlertDialogFooter>
          </div>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
};


export default AgentList;
