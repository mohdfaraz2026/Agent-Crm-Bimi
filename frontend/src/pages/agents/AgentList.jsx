import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { ROLES } from '../../utils/constants';
import agentService from '../../services/agentService';
import { agentSourceService } from '../../services/agentSourceService';
import externalSearchService from '../../services/externalSearchService';
import { getFullUrl } from '../../utils/helpers';
import {
  Building, Globe, Check, Save, Loader2, Shield, Search, Star, ShieldAlert, ShieldCheck, Plus, ChevronRight, ChevronDown, ChevronUp, MapPin, Mail, Phone, Lock, Unlock, Settings, UploadCloud, Download, BarChart3, RefreshCw, ExternalLink, Filter, AlertTriangle, MessageSquare, Smartphone, Clock, RotateCcw, Users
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

const sanitizeDigits = (value = '') => String(value || '').replace(/\D/g, '');

const normalizeCountryCode = (countryCode = '') => {
  const raw = String(countryCode || '').trim();
  if (!raw) return '';
  if (raw.startsWith('+')) return sanitizeDigits(raw);
  if (raw.startsWith('00')) return sanitizeDigits(raw.slice(2));
  return sanitizeDigits(raw);
};

const getAgentCountryCode = (agent = {}) => {
  const candidates = [
    agent?.countryCode,
    agent?.country_code,
    agent?.countrycode,
    agent?.c_code,
    agent?.phoneCountryCode,
    agent?.phone_country_code,
    agent?.dialCode,
    agent?.dial_code,
    agent?.countryDialCode,
    agent?.country_dial_code,
  ];

  for (const candidate of candidates) {
    const normalized = normalizeCountryCode(candidate);
    if (normalized) return normalized;
  }

  return '';
};

const getAgentPhone = (agent = {}) =>
  String(
    agent?.phone ??
    agent?.phoneNumber ??
    agent?.phone_number ??
    agent?.mobile ??
    ''
  ).trim();

const normalizeDisplayNamePart = (value = '') => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  return /^n\/?a$/i.test(trimmed) ? '' : trimmed;
};

const getAgentDisplayName = (firstName = '', lastName = '') => {
  const first = normalizeDisplayNamePart(firstName);
  const last = normalizeDisplayNamePart(lastName);
  return [first, last].filter(Boolean).join(' ').trim() || first || last || '';
};

const buildDisplayPhone = (agent = {}) => {
  const phoneRaw = getAgentPhone(agent);
  const phoneDigits = sanitizeDigits(phoneRaw);
  const ccDigits = getAgentCountryCode(agent);

  if (!phoneRaw && !phoneDigits) return 'N/A';
  if (!ccDigits) {
    if (phoneRaw.startsWith('+')) return `+${phoneDigits}`;
    if (phoneRaw.startsWith('00')) return `+${sanitizeDigits(phoneRaw.slice(2))}`;
    if (phoneDigits.length > 10) return `+${phoneDigits}`;
    return phoneRaw || phoneDigits;
  }

  let localNumber = phoneRaw || phoneDigits;

  if (phoneDigits && phoneDigits.startsWith(ccDigits) && phoneDigits.length > ccDigits.length + 5) {
    const strippedLocal = phoneDigits.slice(ccDigits.length);
    if (strippedLocal) localNumber = strippedLocal;
  }

  return `+${ccDigits}${localNumber ? ` ${localNumber}` : ''}`.trim();
};

const buildInternationalPhone = (countryCode, phone) => {
  const rawPhone = String(phone || '').trim();
  if (!rawPhone) return '';

  const cc = normalizeCountryCode(countryCode);
  const allDigits = sanitizeDigits(rawPhone);
  if (!allDigits) return '';

  if (cc) {
    let local = allDigits.replace(/^0+/, '');
    // If phone already includes country code, avoid duplicating it in links.
    if (local.startsWith(cc) && local.length > cc.length + 5) {
      local = local.slice(cc.length);
    }
    return local ? `+${cc}${local}` : '';
  }

  if (rawPhone.startsWith('+')) return `+${allDigits}`;
  if (rawPhone.startsWith('00')) return `+${sanitizeDigits(rawPhone.slice(2))}`;

  // If code is stored inside phone itself (e.g. 9198...), use as international.
  if (allDigits.length > 10) return `+${allDigits}`;

  // No country code available in reliable format.
  return '';
};

const buildContactLinks = (agent = {}) => {
  const email = String(agent?.email || '').trim();
  const phoneRaw = getAgentPhone(agent);
  const phoneDigits = sanitizeDigits(phoneRaw);
  const ccDigits = getAgentCountryCode(agent);
  const intlPhone = buildInternationalPhone(ccDigits, phoneRaw);
  const whatsappPhone = intlPhone ? intlPhone.replace('+', '') : '';
  const displayPhone = buildDisplayPhone(agent);

  const agentName = String(agent?.firstName || '').trim() || 'there';
  const whatsappText = encodeURIComponent(`Hello ${agentName}, I would like to connect with you.`);

  return {
    displayPhone: displayPhone || 'N/A',
    email: email || 'N/A',
    hasPhone: Boolean(phoneDigits || intlPhone),
    hasEmail: Boolean(email),
    telHref: intlPhone ? `tel:${intlPhone}` : (phoneDigits ? `tel:${phoneDigits}` : ''),
    whatsappHref: whatsappPhone ? `https://api.whatsapp.com/send?phone=${whatsappPhone}&text=${whatsappText}` : '',
    mailHref: email ? `mailto:${email}` : '',
  };
};

const normalizeActivityStatusFilter = (value = '') => {
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'active') return 'Active';
  if (normalized === 'moderate') return 'Moderate';
  if (normalized === 'inactive') return 'Inactive';
  return '';
};

const AgentList = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useSelector((state) => state.auth);
  const userRole = user?.role;
  const isTrashView = location.pathname === '/agents/trash';
  const isCounsellor = userRole === ROLES.COUNSELLOR || userRole === ROLES.COUNSELLOR_STAFF;
  const [contactAction, setContactAction] = useState(null); // { type: 'phone' | 'email', agent: Object }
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
  const [bulkIntervalSeconds, setBulkIntervalSeconds] = useState(5);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkError, setBulkError] = useState('');
  const [bulkResult, setBulkResult] = useState(null);
  const [bulkEmailJobId, setBulkEmailJobId] = useState(null);
  const [isBulkProgressModalOpen, setIsBulkProgressModalOpen] = useState(false);
  const [bulkProgressLoading, setBulkProgressLoading] = useState(false);
  const [bulkProgressError, setBulkProgressError] = useState('');
  const [bulkProgressData, setBulkProgressData] = useState(null);
  const [bulkRowCount, setBulkRowCount] = useState(0);
  const [bulkChunkCount, setBulkChunkCount] = useState(0);

  // Delete confirmation state
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [restoreConfirm, setRestoreConfirm] = useState(null);

  // Permissions Confirmation State
  const [permissionConfirm, setPermissionConfirm] = useState(null);

  // Filter state
  const [filterInputs, setFilterInputs] = useState({
    source: '',
    search: '',
    status: 'all',
    country: '',
    state: '',
    city: '',
    activityStatus: '',
    authLetterStatus: '',
    fromDate: '',
    toDate: ''
  });
  const [appliedFilters, setAppliedFilters] = useState({
    source: '',
    search: '',
    status: 'all',
    country: '',
    state: '',
    city: '',
    activityStatus: '',
    authLetterStatus: '',
    fromDate: '',
    toDate: ''
  });
  const [expandedRows, setExpandedRows] = useState(new Set());

  const toggleRow = (id) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedRows(newExpanded);
  };

  const [locations, setLocations] = useState({ countries: [], states: [], cities: [], sources: [] });

  // Unified location fetching already includes sources now.
  // Re-run whenever relevant location data changes.

  useEffect(() => {
    const fetchLocations = async () => {
      try {
        const res = await agentService.getUniqueLocations({
          source: filterInputs.source,
          status: filterInputs.status === 'all' ? '' : filterInputs.status,
          country: filterInputs.country,
          state: filterInputs.state,
          city: filterInputs.city,
          ...(isTrashView && { onlyDeleted: 'true' })
        });
        if (res?.success) {
          setLocations(res.data);
        }
      } catch (err) {
        console.error('Failed to fetch agent locations', err);
      }
    };
    fetchLocations();
  }, [filterInputs.source, filterInputs.status, filterInputs.country, filterInputs.state, filterInputs.city, isTrashView]);

  useEffect(() => {
    if (isTrashView || !location.search) return;
    const query = new URLSearchParams(location.search);
    const hasFilterQuery = ['source', 'search', 'status', 'country', 'state', 'city', 'activityStatus', 'authLetterStatus'].some((key) => query.has(key));
    if (!hasFilterQuery) return;

    const nextFilters = {
      source: query.get('source') || '',
      search: query.get('search') || '',
      status: query.get('status') || 'all',
      country: query.get('country') || '',
      state: query.get('state') || '',
      city: query.get('city') || '',
      activityStatus: normalizeActivityStatusFilter(query.get('activityStatus')),
      authLetterStatus: query.get('authLetterStatus') || '',
      fromDate: query.get('fromDate') || '',
      toDate: query.get('toDate') || '',
    };

    setFilterInputs(nextFilters);
    setAppliedFilters(nextFilters);
  }, [location.search, isTrashView]);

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

  const fetchAgents = async (page = 1, limit = pagination.limit) => {
    try {
      setLoading(true);
      const params = {
        page,
        limit,
        source: appliedFilters.source,
        search: appliedFilters.search,
        country: appliedFilters.country,
        state: appliedFilters.state,
        city: appliedFilters.city,
        status: appliedFilters.status === 'all' ? '' : appliedFilters.status,
        activityStatus: appliedFilters.activityStatus,
        authLetterStatus: appliedFilters.authLetterStatus,
        fromDate: appliedFilters.fromDate,
        toDate: appliedFilters.toDate,
      };
      const data = isTrashView
        ? await agentService.getTrashAgents(params)
        : await agentService.getAgents(params);
      setAgents(data.data || []);
      setPagination({
        ...pagination,
        page: data.pagination?.page || page,
        limit: data.pagination?.limit || limit,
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
    const emptyFilters = { source: '', search: '', status: 'all', country: '', state: '', city: '', activityStatus: '', authLetterStatus: '', fromDate: '', toDate: '' };
    setFilterInputs(emptyFilters);
    setAppliedFilters(emptyFilters);
  };

  useEffect(() => {
    fetchAgents(1);
  }, [appliedFilters, isTrashView]);

  useEffect(() => {
    if (location.state?.openBulkModal) {
      setIsBulkModalOpen(true);
      // Clean up state to prevent modal from re-opening on manual refresh or other navigations
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, navigate, location.pathname]);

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
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleLimitChange = (newLimit) => {
    const limit = parseInt(newLimit);
    setPagination(prev => ({ ...prev, limit, page: 1 }));
    fetchAgents(1, limit);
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
      const file = e.target.files[0];
      setBulkFile(file);
      setBulkError('');
      setBulkResult(null);

      // Count rows and chunks
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const bstr = evt.target.result;
          const wb = XLSX.read(bstr, { type: 'binary' });
          const wsname = wb.SheetNames[0];
          const ws = wb.Sheets[wsname];
          const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
          
          // Filter out rows that are completely empty (excluding the header at index 0)
          const dataRows = rows.slice(1).filter(row => 
            row && row.some(cell => cell !== null && cell !== undefined && String(cell).trim() !== "")
          );
          
          const count = dataRows.length;
          setBulkRowCount(count);
          setBulkChunkCount(Math.ceil(count / 50));
        } catch (err) {
          console.error('Failed to parse file for row counting', err);
          setBulkRowCount(0);
          setBulkChunkCount(0);
        }
      };
      reader.readAsBinaryString(file);
    }
  };

  const handleBulkSubmit = async (e) => {
    e.preventDefault();
    if (!bulkFile) {
      setBulkError('Please select a file to upload');
      return;
    }

    const parsedInterval = Number.parseInt(bulkIntervalSeconds, 10);
    const normalizedInterval = Number.isFinite(parsedInterval) && parsedInterval > 0 ? parsedInterval : 5;

    setBulkLoading(true);
    setBulkError('');
    setBulkResult(null);

    const formData = new FormData();
    formData.append('file', bulkFile);
    formData.append('intervalSeconds', String(normalizedInterval));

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
    setBulkIntervalSeconds(5);
    setBulkError('');
    setBulkResult(null);
    setBulkRowCount(0);
    setBulkChunkCount(0);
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
      if (isTrashView) {
        await agentService.permanentlyDeleteAgent(deleteConfirm._id);
        toast.success(`Agent "${deleteConfirm.companyName}" permanently deleted successfully`);
      } else {
        await agentService.deleteAgent(deleteConfirm._id);
        toast.success(`Agent "${deleteConfirm.companyName}" deleted successfully`);
      }
      setDeleteConfirm(null);
      fetchAgents(pagination.page);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete agent');
      setDeleteConfirm(null);
    }
  };

  const handleRestore = async () => {
    if (!restoreConfirm) return;

    try {
      await agentService.restoreAgent(restoreConfirm._id);
      toast.success(`Agent "${restoreConfirm.companyName}" restored successfully`);
      setRestoreConfirm(null);
      fetchAgents(pagination.page);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to restore agent');
      setRestoreConfirm(null);
    }
  };

  if (loading && agents.length === 0) {
    return (
      <div className="p-6 flex justify-center items-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  const contactLinks = buildContactLinks(contactAction?.agent);

  return (
    <div className="p-4 sm:p-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: isTrashView ? 'Agents Trash' : 'Agents List' }
        ]}
      />

      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">{isTrashView ? 'Agents Trash' : 'Agents'}</h1>
          {isTrashView && (
            <p className="mt-1 text-sm text-gray-600">Only Super Admin can restore or permanently delete trashed agents.</p>
          )}
        </div>
        {!isTrashView && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
            <button
              onClick={() => setIsBulkModalOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 font-medium text-white transition duration-200 shadow-lg shadow-emerald-100 hover:bg-emerald-700 sm:w-auto"
            >
              <UploadCloud size={18} />
              <span>Bulk Add Agents</span>
            </button>
            <button
              onClick={() => navigate('/agents/create')}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 font-medium text-white transition duration-200 shadow-lg shadow-blue-100 hover:bg-blue-700 sm:w-auto"
            >
              <Plus size={18} />
              <span>Add New Agent</span>
            </button>
          </div>
        )}
      </div>


      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
          {error}
        </div>
      )}

      {/* Unified Filter Bar */}
      <div className="mb-6 rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center gap-2 mb-4">
          <Filter size={18} className="text-blue-600 shrink-0" />
          <h2 className="text-lg font-semibold text-gray-900">Filters</h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">Source</label>
            <select
              value={filterInputs.source}
              onChange={(e) => setFilterInputs({
                ...filterInputs,
                source: e.target.value,
                country: '',
                state: '',
                city: ''
              })}
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
            >
              <option value="">All Sources</option>
              {locations.sources.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">Status</label>
            <select
              value={filterInputs.status}
              onChange={(e) => setFilterInputs({ ...filterInputs, status: e.target.value })}
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
            >
              <option value="all">All Status</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="declined">Declined</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">Country</label>
            <select
              value={filterInputs.country}
              onChange={handleCountryChange}
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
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
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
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
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <option value="">All Cities</option>
              {locations.cities.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">Activity Status</label>
            <select
              value={filterInputs.activityStatus}
              onChange={(e) => setFilterInputs({ ...filterInputs, activityStatus: e.target.value })}
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
            >
              <option value="">All Activity Status</option>
              <option value="Active">Active (5+ Apps)</option>
              <option value="Moderate">Moderate (2-4 Apps)</option>
              <option value="Inactive">Inactive (0-1 Apps)</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">Auth Letter</label>
            <select
              value={filterInputs.authLetterStatus}
              onChange={(e) => setFilterInputs({ ...filterInputs, authLetterStatus: e.target.value })}
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
            >
              <option value="">All</option>
              <option value="issued">Issued</option>
              <option value="not_issued">Not Issued</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">From Date</label>
            <input
              type="date"
              value={filterInputs.fromDate}
              onChange={(e) => setFilterInputs({ ...filterInputs, fromDate: e.target.value })}
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">To Date</label>
            <input
              type="date"
              value={filterInputs.toDate}
              onChange={(e) => setFilterInputs({ ...filterInputs, toDate: e.target.value })}
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
            />
          </div>

          <div className="md:col-span-2 lg:col-span-2">
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">Search</label>
            <div className="relative group">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                placeholder="Search by name, email, company or unique ID"
                value={filterInputs.search}
                onChange={(e) => setFilterInputs({ ...filterInputs, search: e.target.value })}
                className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <button
            onClick={handleResetFilter}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-6 py-2.5 text-sm font-bold text-gray-700 shadow-sm transition-all hover:bg-gray-50 sm:w-auto"
          >
            <RefreshCw size={16} />
            Reset Filters
          </button>
          <button
            onClick={handleApplyFilter}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-blue-100 transition-all hover:bg-blue-700 sm:w-auto"
          >
            <Check size={16} />
            Apply Filters
          </button>
        </div>

      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        {agents.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 2xl:hidden text-center w-10"></th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Agent ID</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Agent Profile</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden sm:table-cell">Contact</th>
                   <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden xl:table-cell">Source</th>
                  {!isCounsellor && !isTrashView && <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider hidden 2xl:table-cell">Permission</th>}
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden 2xl:table-cell">Activity Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden md:table-cell">Authorization Letter</th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider hidden 2xl:table-cell">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {agents.map((agent, index) => {
                  const authorizationLetterPath = getAuthorizationLetterPath(agent);
                  const hasAuthorizationLetter = Boolean(authorizationLetterPath);
                  const rowContactLinks = buildContactLinks(agent);
                  return (
                  <React.Fragment key={agent._id}>
                  <tr className={`hover:bg-gray-50 transition-colors ${expandedRows.has(agent._id) ? 'bg-blue-50/20' : ''}`}>
                    <td className="px-4 py-4 2xl:hidden text-center">
                      <button
                        onClick={() => toggleRow(agent._id)}
                        className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 hover:text-blue-600 transition-all"
                      >
                        {expandedRows.has(agent._id) ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                      </button>
                    </td>
                    <td className="px-6 py-4 text-sm font-bold text-blue-600">
                      <span className="text-gray-400 text-xs font-semibold block mb-1">#{(pagination.page - 1) * pagination.limit + index + 1}</span>
                      <div className="font-bold">
                        {agent.uniqueId ? (
                          <Link
                            to={`/agents/view/${agent._id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:text-blue-800 transition-colors"
                          >
                            {agent.uniqueId}
                          </Link>
                        ) : (
                          '-'
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        <div className="text-sm font-bold text-gray-900">
                          {getAgentDisplayName(agent.firstName, agent.lastName)}
                        </div>
                        <div className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded w-fit capitalize">
                          {agent.companyName}
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1 text-xs text-gray-600 font-semibold">
                            <MapPin size={13} className="text-gray-400 shrink-0" />
                            {[agent.city, agent.state].filter(Boolean).join(', ')}
                          </div>
                          {agent.country && (
                            <div className="text-xs text-gray-500 font-semibold pl-[17px]">
                              {agent.country}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 hidden sm:table-cell">
                      <div className="flex flex-col gap-1">
                        <div 
                          className="flex items-center gap-1.5 text-sm text-gray-700 hover:text-blue-600 cursor-pointer transition-colors"
                          onClick={() => setContactAction({ type: 'email', agent })}
                        >
                          <Mail size={14} className="text-gray-400" />
                          <span>{agent.email}</span>
                        </div>
                        <div
                          className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-blue-600 cursor-pointer transition-colors"
                          onClick={() => setContactAction({ type: 'phone', agent })}
                        >
                          <Phone size={14} className="text-gray-400" />
                          <span>{rowContactLinks.displayPhone}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 hidden xl:table-cell">
                      <span className="text-sm font-medium text-gray-700">
                        {agent?.source?.name || 'N/A'}
                      </span>
                    </td>
                    {!isCounsellor && !isTrashView && (
                      <td className="px-6 py-4 whitespace-nowrap text-center hidden 2xl:table-cell">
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
                    )}
                    <td className="px-6 py-4 whitespace-nowrap hidden 2xl:table-cell">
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
                    <td className="px-6 py-4 hidden md:table-cell">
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
                    <td className="px-6 py-4 text-center text-sm font-medium hidden 2xl:table-cell">
                      <div className="flex space-x-3">
                        <button
                          onClick={() => window.open(`/agents/view/${agent._id}`, '_blank', 'noopener,noreferrer')}
                          className="text-green-600 hover:text-green-900 cursor-pointer"
                          title="View Details"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                        </button>
                        {isTrashView ? (
                          <>
                            <button
                              onClick={() => setRestoreConfirm(agent)}
                              className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
                              title="Restore Agent"
                            >
                              <RotateCcw size={18} />
                            </button>
                            <button
                              onClick={() => setDeleteConfirm(agent)}
                              className="text-red-600 hover:text-red-900 cursor-pointer"
                              title="Delete Permanently"
                            >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => setDeleteConfirm(agent)}
                            className="text-red-600 hover:text-red-900 cursor-pointer"
                            title="Delete Agent"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>

                  {/* Expanded Row Details */}
                  {expandedRows.has(agent._id) && (
                    <tr className="2xl:hidden bg-slate-50/50 border-t border-slate-100/60">
                      <td colSpan="10" className="px-4 sm:px-6 py-5">
                        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
                          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 sm:hidden">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Contact</p>
                              <div className="space-y-1.5">
                                <button
                                  onClick={() => setContactAction({ type: 'email', agent })}
                                  className="w-full text-left text-xs font-semibold text-slate-700 hover:text-blue-600 cursor-pointer"
                                >
                                  <span className="inline-flex items-center gap-1.5">
                                    <Mail size={12} className="text-slate-400" />
                                    {agent.email || 'N/A'}
                                  </span>
                                </button>
                                <button
                                  onClick={() => setContactAction({ type: 'phone', agent })}
                                  className="w-full text-left text-xs font-semibold text-slate-700 hover:text-blue-600 cursor-pointer"
                                >
                                  <span className="inline-flex items-center gap-1.5">
                                    <Phone size={12} className="text-slate-400" />
                                    {rowContactLinks.displayPhone || 'N/A'}
                                  </span>
                                </button>
                              </div>
                            </div>

                            {!isCounsellor && !isTrashView && (
                              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Security Access</p>
                                <button
                                  onClick={() => setPermissionConfirm({
                                    id: agent._id,
                                    canLogin: !(agent.canLogin !== false),
                                    firstName: agent.firstName,
                                    lastName: agent.lastName
                                  })}
                                  className={`inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors ${agent.canLogin === false
                                    ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}
                                >
                                  {agent.canLogin === false ? <ShieldAlert size={14} /> : <ShieldCheck size={14} />}
                                  {agent.canLogin === false ? 'Enable Access' : 'Disable Access'}
                                </button>
                              </div>
                            )}

                            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Status</p>
                              <span className={`inline-flex px-3 py-1 text-xs font-bold rounded-full border ${agent.activityStatus === 'Active'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-100'
                                : agent.activityStatus === 'Moderate'
                                  ? 'bg-amber-50 text-amber-700 border-amber-100'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                                {agent.activityStatus || 'Inactive'}
                              </span>
                            </div>

                            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 xl:hidden">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Origin</p>
                              <p className="text-sm font-semibold text-slate-700">{agent?.source?.name || 'Manual Registration'}</p>
                            </div>

                            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 md:hidden">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Authorization Letter</p>
                              <div className="flex items-center gap-2">
                                <span className={`inline-flex px-2.5 py-1 text-xs font-semibold rounded-md border ${hasAuthorizationLetter
                                  ? 'bg-blue-50 text-blue-700 border-blue-100'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                                  {hasAuthorizationLetter ? 'Issued' : 'Not Issued'}
                                </span>
                                {hasAuthorizationLetter && (
                                  <a
                                    href={getFullUrl(authorizationLetterPath)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1 rounded-md text-blue-600 hover:text-blue-800 hover:bg-blue-100 transition-colors"
                                  >
                                    <ExternalLink size={12} />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="mt-4 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => window.open(`/agents/view/${agent._id}`, '_blank', 'noopener,noreferrer')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-blue-200 bg-white text-blue-700 hover:bg-blue-50 text-xs font-semibold transition-colors"
                            >
                              <ExternalLink size={14} />
                              Full Profile
                            </button>

                            {isTrashView ? (
                              <>
                                <button
                                  onClick={() => setRestoreConfirm(agent)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold transition-colors"
                                >
                                  <RotateCcw size={14} />
                                  Restore
                                </button>
                                <button
                                  onClick={() => setDeleteConfirm(agent)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 text-xs font-bold transition-colors"
                                >
                                  <AlertTriangle size={14} />
                                  Delete Permanently
                                </button>
                              </>
                            ) : (
                              <button
                                onClick={() => setDeleteConfirm(agent)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-red-200 bg-white text-red-700 hover:bg-red-50 text-xs font-semibold transition-colors"
                              >
                                <AlertTriangle size={14} />
                                Remove Agent
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                  </React.Fragment>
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
              {isTrashView ? 'No agents found in trash.' : 'Start by adding your first agent to the system.'}
            </p>
            {!isTrashView && (
              <button
                onClick={() => navigate('/agents/create')}
                className="bg-indigo-600 text-white px-6 py-3 rounded-xl hover:bg-indigo-700 transition-all font-bold shadow-lg shadow-indigo-200"
              >
                Add First Agent
              </button>
            )}
          </div>
        )}

        <div className="bg-gray-50 px-4 py-3 border-t border-gray-200 sm:px-6">
          <div className="flex items-center justify-between">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="text-sm text-gray-700 whitespace-nowrap">
                Showing{' '}
                <span className="font-bold text-gray-900">
                  {pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}
                </span>{' '}
                to{' '}
                <span className="font-bold text-gray-900">
                  {Math.min(pagination.page * pagination.limit, pagination.total)}
                </span>{' '}
                of{' '}
                <span className="font-bold text-gray-900">{pagination.total}</span>{' '}
                results
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-400 font-bold uppercase tracking-wider">Per Page:</span>
                <select
                  value={pagination.limit}
                  onChange={(e) => handleLimitChange(e.target.value)}
                  className="bg-white border border-gray-200 rounded-lg text-xs font-bold py-1 px-2.5 outline-none focus:ring-2 focus:ring-blue-500/20 transition-all cursor-pointer shadow-sm text-gray-700"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>
            <div className="flex space-x-2">
              <button
                onClick={() => handlePageChange(pagination.page - 1)}
                disabled={pagination.page === 1}
                className={`px-4 py-2 border border-gray-300 rounded-xl text-sm font-bold transition-all ${pagination.page === 1
                  ? 'bg-gray-50 text-gray-400 cursor-not-allowed border-gray-200'
                  : 'bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400 cursor-pointer shadow-sm'
                  }`}
              >
                Previous
              </button>

              <div className="flex items-center gap-1.5">
                {(() => {
                  const pages = [];
                  const totalPages = pagination.totalPages;
                  const currentPage = pagination.page;

                  if (totalPages > 0) {
                    pages.push(
                      <button
                        key={1}
                        onClick={() => handlePageChange(1)}
                        className={`w-9 h-9 border rounded-xl text-sm font-bold transition-all ${currentPage === 1
                          ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-100'
                          : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'
                          }`}
                      >
                        1
                      </button>
                    );
                  }

                  if (currentPage > 3) {
                    pages.push(<span key="dots-1" className="px-1 text-gray-400 font-bold">...</span>);
                  }

                  for (let i = Math.max(2, currentPage - 1); i <= Math.min(totalPages - 1, currentPage + 1); i++) {
                    pages.push(
                      <button
                        key={i}
                        onClick={() => handlePageChange(i)}
                        className={`w-9 h-9 border rounded-xl text-sm font-bold transition-all ${currentPage === i
                          ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-100'
                          : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'
                          }`}
                      >
                        {i}
                      </button>
                    );
                  }

                  if (currentPage < totalPages - 2) {
                    pages.push(<span key="dots-2" className="px-1 text-gray-400 font-bold">...</span>);
                  }

                  if (totalPages > 1) {
                    pages.push(
                      <button
                        key={totalPages}
                        onClick={() => handlePageChange(totalPages)}
                        className={`w-9 h-9 border rounded-xl text-sm font-bold transition-all ${currentPage === totalPages
                          ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-100'
                          : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'
                          }`}
                      >
                        {totalPages}
                      </button>
                    );
                  }

                  return pages;
                })()}
              </div>

              <button
                onClick={() => handlePageChange(pagination.page + 1)}
                disabled={pagination.page === pagination.totalPages}
                className={`px-4 py-2 border border-gray-300 rounded-xl text-sm font-bold transition-all ${pagination.page === pagination.totalPages
                  ? 'bg-gray-50 text-gray-400 cursor-not-allowed border-gray-200'
                  : 'bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400 cursor-pointer shadow-sm'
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
                <div className="bg-gradient-to-br from-blue-50 to-indigo-50/30 border border-blue-100 rounded-2xl overflow-hidden shadow-sm">
                  <div className="px-4 py-3 bg-white/50 border-b border-blue-50 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                      <span className="text-[11px] font-black text-blue-900 uppercase tracking-widest">File Analysis</span>
                    </div>
                    <span className="px-2 py-0.5 bg-blue-600 text-white text-[9px] font-black rounded-lg uppercase tracking-tight shadow-sm shadow-blue-200">
                      Auto-Chunking Enabled
                    </span>
                  </div>
                  
                  <div className="p-4 space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-white/80 backdrop-blur-sm p-3.5 rounded-xl border border-white flex flex-col items-center justify-center text-center shadow-sm">
                        <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg mb-1.5">
                          <Users size={16} />
                        </div>
                        <span className="text-2xl font-black text-gray-900 tracking-tighter tabular-nums">{bulkRowCount}</span>
                        <span className="text-[10px] text-gray-400 font-bold uppercase tracking-tight">Total Records</span>
                      </div>
                      
                      <div className="bg-white/80 backdrop-blur-sm p-3.5 rounded-xl border border-white flex flex-col items-center justify-center text-center shadow-sm">
                        <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg mb-1.5">
                          <BarChart3 size={16} />
                        </div>
                        <span className="text-2xl font-black text-gray-900 tracking-tighter tabular-nums">{bulkChunkCount}</span>
                        <span className="text-[10px] text-gray-400 font-bold uppercase tracking-tight">Total Chunks</span>
                      </div>
                    </div>

                    <div className="bg-white/40 border border-white/60 rounded-xl p-3 space-y-2.5">
                      <h5 className="text-[10px] font-black text-gray-500 uppercase tracking-widest px-1">Sending Logic</h5>
                      <div className="space-y-2">
                        <div className="flex items-center gap-3">
                          <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 text-[10px] font-bold border border-blue-200">50</div>
                          <span className="text-xs text-gray-700 font-semibold leading-none">Records per chunk</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 border border-indigo-200">
                            <Clock size={12} />
                          </div>
                          <span className="text-xs text-gray-700 font-semibold leading-none">1-hour gap between chunks</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {!bulkResult && bulkFile && (
                <div className="space-y-2.5 pt-2">
                  <div className="flex items-center justify-between px-1">
                    <label className="text-[11px] font-black text-gray-500 uppercase tracking-widest">
                      Email Interval
                    </label>
                    <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                      Per Email
                    </span>
                  </div>
                  <div className="relative flex items-center group">
                    <Clock className="absolute left-4 text-gray-400 group-focus-within:text-blue-600 transition-colors" size={16} />
                    <input
                      type="number"
                      min="1"
                      step="1"
                      className="w-full pl-12 pr-20 py-3 bg-gray-50/50 border border-gray-200 rounded-2xl focus:ring-4 focus:ring-blue-500/5 focus:border-blue-500 focus:bg-white transition-all outline-none text-sm font-bold placeholder:font-normal"
                      value={bulkIntervalSeconds}
                      placeholder="Interval in seconds"
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '') {
                          setBulkIntervalSeconds('');
                        } else {
                          const num = parseInt(val, 10);
                          setBulkIntervalSeconds(isNaN(num) ? 1 : Math.max(1, num));
                        }
                      }}
                    />
                    <div className="absolute right-4 px-2 py-1 bg-gray-100 rounded-lg">
                      <span className="text-[10px] font-black text-gray-500 uppercase tracking-tighter">Secs</span>
                    </div>
                  </div>
                  <p className="text-[10px] text-gray-400 font-semibold px-2 flex items-center gap-1.5 italic">
                    <AlertTriangle size={10} className="text-amber-500" />
                    Recommended: 5-10 seconds for high deliverability.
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

          {/* View Import History link — always shown at bottom of bulk modal */}
          <div className="border-t pt-3">
            <button
              type="button"
              onClick={() => {
                closeBulkModal();
                navigate('/agents/bulk-history');
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-sm font-semibold transition-colors"
            >
              <BarChart3 size={15} />
              View Import History & Open Tracking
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
                  {bulkProgressData.intervalSeconds && (
                    <p><span className="font-semibold">Interval:</span> {bulkProgressData.intervalSeconds} second(s)</p>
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
              {isTrashView ? (
                <>
                  This will permanently delete the agent{' '}
                  <strong>{deleteConfirm?.companyName}</strong> from trash. This action cannot be undone.
                </>
              ) : (
                <>
                  This will permanently delete the agent{' '}
                  <strong>{deleteConfirm?.companyName}</strong>. This action cannot be undone.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-500"
            >
              {isTrashView ? 'Delete Permanently' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!restoreConfirm} onOpenChange={() => setRestoreConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restore Agent</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to restore agent <strong>{restoreConfirm?.companyName}</strong> from trash?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRestore}
              className="bg-emerald-600 hover:bg-emerald-700 focus:ring-emerald-500"
            >
              Restore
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
                <span className="text-gray-900 font-bold">{getAgentDisplayName(permissionConfirm?.firstName, permissionConfirm?.lastName)}</span>?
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

      {/* Contact Action AlertDialog */}
      {/* Contact Action AlertDialog */}
      <AlertDialog open={!!contactAction} onOpenChange={() => setContactAction(null)}>
        <AlertDialogContent 
          className="w-[95%] sm:max-w-lg rounded-2xl p-4 sm:p-6 overflow-hidden"
          onPointerDownOutside={() => setContactAction(null)}
          onEscapeKeyDown={() => setContactAction(null)}
        >
          <AlertDialogHeader>
            <div className="flex items-center gap-3 mb-2">
              <div className={`p-2 rounded-lg ${contactAction?.type === 'phone' ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'}`}>
                {contactAction?.type === 'phone' ? <Smartphone size={24} /> : <Mail size={24} />}
              </div>
              <AlertDialogTitle className="text-lg sm:text-xl font-bold">
                {contactAction?.type === 'phone' ? 'Contact Agent' : 'Email Agent'}
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-gray-600 text-sm">
              Choose how you would like to reach {getAgentDisplayName(contactAction?.agent?.firstName, contactAction?.agent?.lastName)}.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="py-4">
            <div className="p-3 sm:p-4 bg-gray-50 rounded-xl border border-gray-100 flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase tracking-wider">
                  {contactAction?.type === 'phone' ? 'Phone Number' : 'Email Address'}
                </p>
                <p className="text-xs sm:text-sm font-semibold text-gray-900 mt-0.5 break-all">
                  {contactAction?.type === 'phone' 
                    ? contactLinks.displayPhone
                    : contactLinks.email}
                </p>
              </div>
              <div className={`p-2 rounded-full shrink-0 ${contactAction?.type === 'phone' ? 'bg-emerald-100 text-emerald-600' : 'bg-blue-100 text-blue-600'}`}>
                {contactAction?.type === 'phone' ? <Phone size={16} /> : <Mail size={16} />}
              </div>
            </div>
          </div>

          <AlertDialogFooter className="flex flex-col sm:flex-row sm:justify-end gap-3 px-1 sm:px-0">
            <AlertDialogCancel className="w-full sm:w-auto order-3 sm:order-1 rounded-xl border-2 border-gray-100 hover:bg-gray-50 text-gray-600 font-bold py-2 sm:py-2.5 transition-all text-sm cursor-pointer shadow-sm mt-0">
              Cancel
            </AlertDialogCancel>
            
            <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 w-full sm:w-auto order-1 sm:order-2">
              {contactAction?.type === 'phone' ? (
                <>
                  <AlertDialogAction
                    asChild
                    className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl py-5 sm:py-6 font-bold transition-all shadow-lg shadow-indigo-100 cursor-pointer border-none"
                  >
                    <a 
                      href={contactLinks.telHref || '#'}
                      onClick={(e) => {
                        if (!contactLinks.hasPhone) {
                          e.preventDefault();
                          toast.error('Valid phone number not available for this agent.');
                          return;
                        }
                        setContactAction(null);
                      }}
                      className="flex items-center justify-center gap-2 px-3 sm:px-5"
                    >
                      <Phone size={18} />
                      <span className="truncate">Make a Call</span>
                    </a>
                  </AlertDialogAction>
                  <AlertDialogAction
                    asChild
                    className="w-full sm:w-auto bg-green-600 hover:bg-green-700 text-white rounded-xl py-5 sm:py-6 font-bold transition-all shadow-lg shadow-green-100 cursor-pointer border-none"
                  >
                    <a 
                      href={contactLinks.whatsappHref || '#'}
                      target="_blank" 
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        if (!contactLinks.hasPhone) {
                          e.preventDefault();
                          toast.error('Valid phone number not available for WhatsApp.');
                          return;
                        }
                        setContactAction(null);
                      }}
                      className="flex items-center justify-center gap-2 px-3 sm:px-5"
                    >
                      <MessageSquare size={18} />
                      <span className="truncate">Send WhatsApp</span>
                    </a>
                  </AlertDialogAction>
                </>
              ) : (
                <AlertDialogAction
                  asChild
                  className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white rounded-xl py-5 sm:py-6 font-bold transition-all shadow-lg shadow-blue-100 cursor-pointer border-none"
                >
                  <a 
                    href={contactLinks.mailHref || '#'}
                    onClick={(e) => {
                      if (!contactLinks.hasEmail) {
                        e.preventDefault();
                        toast.error('Valid email address not available for this agent.');
                        return;
                      }
                      setContactAction(null);
                    }}
                    className="flex items-center justify-center gap-2 px-3 sm:px-5"
                  >
                    <Mail size={18} />
                    <span className="truncate">Send Mail</span>
                  </a>
                </AlertDialogAction>
              )}
            </div>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
};

export default AgentList;
