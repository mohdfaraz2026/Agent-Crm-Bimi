import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { ROLES } from '../../utils/constants';
import { agentStaffService } from '../../services/agentStaffService';
import agentService from '../../services/agentService';
import {
  Users, Mail, Phone, Shield, Search, Filter, Loader2, Building, User, Smartphone, Clock, CheckCircle2, XCircle, Lock, Unlock, ExternalLink, Trash2, Eye, MapPin, ChevronDown, ChevronUp, RefreshCw, Check, ShieldAlert, ShieldCheck, Hash, GraduationCap
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import { useToast } from '../../components/ui/toast';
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

const SubAgentList = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const [subAgents, setSubAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedRows, setExpandedRows] = useState(new Set());
  
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

  // Filter state
  const [filterInputs, setFilterInputs] = useState({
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

  const [locations, setLocations] = useState({ countries: [], states: [], cities: [] });
  const [statusConfirm, setStatusConfirm] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  const toggleRow = (id) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedRows(newExpanded);
  };

  const fetchLocations = async () => {
    try {
      const res = await agentService.getUniqueLocations({
        country: filterInputs.country,
        state: filterInputs.state,
        city: filterInputs.city
      });
      if (res?.success) {
        setLocations(res.data);
      }
    } catch (err) {
      console.error('Failed to fetch agent locations', err);
    }
  };

  useEffect(() => {
    fetchLocations();
  }, [filterInputs.country, filterInputs.state, filterInputs.city]);

  const fetchSubAgents = async (page = pagination.page, limit = pagination.limit) => {
    try {
      setLoading(true);
      const params = {
        ...appliedFilters,
        page,
        limit,
        status: appliedFilters.status === 'all' ? '' : appliedFilters.status
      };
      const res = await agentStaffService.getStaffForAdmin(params);
      if (res.success) {
        setSubAgents(res.data || []);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      }
      setError(null);
    } catch (err) {
      const msg = err?.response?.data?.message || err?.response?.data?.error || 'Failed to fetch sub-agents';
      setError(msg);
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubAgents(1);
  }, [appliedFilters]);

  const handleApplyFilter = () => {
    setAppliedFilters({ ...filterInputs });
  };

  const handleResetFilter = () => {
    const emptyFilters = { search: '', status: 'all', country: '', state: '', city: '', activityStatus: '', authLetterStatus: '', fromDate: '', toDate: '' };
    setFilterInputs(emptyFilters);
    setAppliedFilters(emptyFilters);
  };

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.totalPages) {
      fetchSubAgents(newPage);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleLimitChange = (newLimit) => {
    const limit = parseInt(newLimit);
    fetchSubAgents(1, limit);
  };

  const handleToggleStatus = async () => {
    if (!statusConfirm) return;
    try {
      await agentStaffService.toggleStaffStatus(statusConfirm._id);
      toast.success(`Sub-agent account is now ${statusConfirm.status === 'active' ? 'inactive' : 'active'}.`);
      setStatusConfirm(null);
      fetchSubAgents();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to update status.');
    }
  };

  const handleDeleteStaff = async () => {
    if (!deleteConfirm) return;
    try {
      await agentStaffService.deleteStaff(deleteConfirm._id);
      toast.success('Sub-agent deleted successfully.');
      setDeleteConfirm(null);
      fetchSubAgents();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to delete sub-agent.');
    }
  };

  const handleCountryChange = (e) => {
    setFilterInputs({
      ...filterInputs,
      country: e.target.value,
      state: '',
      city: ''
    });
  };

  const handleStateChange = (e) => {
    setFilterInputs({
      ...filterInputs,
      state: e.target.value,
      city: ''
    });
  };

  const filteredSubAgents = subAgents;

  if (loading && subAgents.length === 0) {
    return (
      <div className="p-6 flex justify-center items-center h-[400px]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="animate-spin text-blue-600" size={40} />
          <p className="text-gray-500 font-medium">Loading sub-agents...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Sub Agents List' }
        ]}
      />

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
          <Users className="text-blue-600" size={28} />
          Manage Sub Agents
        </h1>
        <p className="mt-1 text-sm text-gray-600">List of all agent staff members across all registered agencies.</p>
      </div>

      {/* Unified Filter Bar */}
      <div className="mb-6 rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center gap-2 mb-4">
          <Filter size={18} className="text-blue-600 shrink-0" />
          <h2 className="text-lg font-semibold text-gray-900">Filters</h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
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
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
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
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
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
              <option value="Active">Active</option>
              <option value="Moderate">Moderate</option>
              <option value="Inactive">Inactive</option>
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
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">Status</label>
            <select
              value={filterInputs.status}
              onChange={(e) => setFilterInputs({ ...filterInputs, status: e.target.value })}
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
            >
              <option value="all">All Access</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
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

          <div className="md:col-span-2 lg:col-span-4">
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">Search</label>
            <div className="relative group">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                placeholder="Search by name, email, ID or agent..."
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
            Reset
          </button>
          <button
            onClick={handleApplyFilter}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-blue-100 transition-all hover:bg-blue-700 sm:w-auto"
          >
            <Check size={16} />
            Apply
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-6 flex items-center gap-2">
          <XCircle size={18} />
          {error}
        </div>
      )}

      {/* Table Section */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="px-4 py-3 xl:hidden text-center w-10"></th>
                <th className="px-6 py-4 text-[11px] font-bold text-gray-400 uppercase tracking-wider">Sub Agent Detail</th>
                <th className="px-6 py-4 text-[11px] font-bold text-gray-400 uppercase tracking-wider hidden sm:table-cell">Agent Info (Parent Agent)</th>
                <th className="px-6 py-4 text-[11px] font-bold text-gray-400 uppercase tracking-wider text-center hidden md:table-cell whitespace-nowrap">Students by Staff</th>
                <th className="px-6 py-4 text-[11px] font-bold text-gray-400 uppercase tracking-wider text-center hidden md:table-cell">Status</th>
                <th className="px-6 py-4 text-[11px] font-bold text-gray-400 uppercase tracking-wider text-center hidden lg:table-cell">Login Access</th>
                <th className="px-6 py-4 text-[11px] font-bold text-gray-400 uppercase tracking-wider text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {subAgents.length > 0 ? (
                subAgents.map((sa, index) => (
                  <React.Fragment key={sa._id}>
                    <tr className={`hover:bg-gray-50/50 transition-colors group ${expandedRows.has(sa._id) ? 'bg-blue-50/20' : ''}`}>
                      <td className="px-4 py-4 xl:hidden text-center">
                        <button
                          onClick={() => toggleRow(sa._id)}
                          className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 hover:text-blue-600 transition-all"
                        >
                          {expandedRows.has(sa._id) ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                        </button>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex gap-3">
                          <span className="text-gray-400 text-[10px] font-bold mt-1 shrink-0">#{(pagination.page - 1) * pagination.limit + index + 1}</span>
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded uppercase tracking-wider w-fit inline-flex items-center gap-1">
                              <Hash size={10} />
                              {sa.uniqueId || 'N/A'}
                            </div>
                            <p className="font-bold text-gray-900 leading-none">{sa.firstName} {sa.lastName}</p>
                            <div className="flex flex-col gap-1 mt-2">
                              {sa.phone && (
                                <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-600">
                                  <Smartphone size={12} className="text-gray-400" />
                                  {sa.phone}
                                </span>
                              )}
                              <span className="flex items-center gap-1.5 text-xs text-gray-500 font-medium">
                                <Mail size={12} className="text-gray-400" />
                                {sa.email}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4 hidden sm:table-cell">
                        {sa.agent_id ? (
                          <div className="space-y-2">
                            <Link 
                              to={`/agents/view/${sa.agent_id._id}`}
                              className="text-[11px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded uppercase tracking-wider w-fit hover:bg-indigo-100 transition-colors inline-flex items-center gap-1"
                            >
                              <Hash size={10} />
                              {sa.agent_id.uniqueId}
                            </Link>
                            <div className="space-y-0.5">
                              <p className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                                <User size={12} className="text-gray-400 shrink-0" />
                                {sa.agent_id.firstName} {sa.agent_id.lastName}
                              </p>
                              <p className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
                                <Building size={12} className="text-gray-400 shrink-0" />
                                {sa.agent_id.companyName}
                              </p>
                            </div>
                            <div className="flex flex-col gap-1 pt-1">
                              {sa.agent_id.phone && (
                                <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-600">
                                  <Phone size={12} className="text-gray-400" />
                                  {sa.agent_id.phone}
                                </span>
                              )}
                              <span className="flex items-center gap-1.5 text-xs text-gray-500 font-medium">
                                <Mail size={12} className="text-gray-400" />
                                {sa.agent_id.email}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <span className="text-sm text-gray-400 italic">No Agent Linked</span>
                        )}
                      </td>

                      <td className="px-6 py-4 text-center hidden md:table-cell">
                        <div className="inline-flex flex-col items-center gap-1">
                          <div className="w-10 h-10 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-all shadow-sm">
                            <GraduationCap size={18} />
                          </div>
                          <span className="text-sm font-bold text-gray-900">{sa.studentCount || 0}</span>
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-tighter">Students</span>
                        </div>
                      </td>

                      <td className="px-6 py-4 text-center hidden md:table-cell">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-full border ${
                          sa.status === 'active' 
                            ? 'text-emerald-700 bg-emerald-50 border-emerald-200' 
                            : 'text-gray-600 bg-gray-100 border-gray-200'
                        }`}>
                          {sa.status === 'active' ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                          {sa.status === 'active' ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-center hidden lg:table-cell">
                        <button
                          onClick={() => setStatusConfirm(sa)}
                          className={`p-2 rounded-lg transition-all border shadow-sm ${
                            sa.status !== 'active'
                              ? 'bg-red-50 text-red-600 border-red-100 hover:bg-red-100'
                              : 'bg-green-50 text-green-600 border-green-100 hover:bg-green-100'
                          }`}
                        >
                          {sa.status !== 'active' ? <Lock size={18} /> : <Unlock size={18} />}
                        </button>
                      </td>

                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => navigate(`/agents/view/${sa.agent_id?._id}`)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                          >
                            <Eye size={18} />
                          </button>
                          <button
                            onClick={() => setDeleteConfirm(sa)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-all"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {/* Expanded Row for Mobile/Small Tablet */}
                    {expandedRows.has(sa._id) && (
                      <tr className="xl:hidden bg-slate-50/50 border-t border-slate-100/60">
                        <td colSpan="7" className="px-4 sm:px-6 py-5">
                          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="sm:hidden">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">Parent Agent</p>
                                {sa.agent_id ? (
                                  <div className="space-y-1.5">
                                    <p className="text-xs font-bold text-indigo-600">ID: {sa.agent_id.uniqueId}</p>
                                    <p className="text-sm font-bold text-gray-800">{sa.agent_id.firstName} {sa.agent_id.lastName}</p>
                                    <p className="text-xs font-bold text-gray-700">{sa.agent_id.companyName}</p>
                                    <p className="text-xs text-gray-500 font-semibold">{sa.agent_id.phone}</p>
                                    <p className="text-xs text-gray-500">{sa.agent_id.email}</p>
                                  </div>
                                ) : (
                                  <p className="text-sm text-gray-400 italic">No Agent Linked</p>
                                )}
                              </div>

                              <div className="md:hidden">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">Student Contribution</p>
                                <div className="flex items-center gap-2">
                                  <span className="text-lg font-bold text-gray-900">{sa.studentCount || 0}</span>
                                  <span className="text-xs text-gray-500">Students added by this staff</span>
                                </div>
                              </div>

                              <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">Access Control</p>
                                <div className="flex items-center gap-3">
                                  <span className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-full border ${
                                    sa.status === 'active' 
                                      ? 'text-emerald-700 bg-emerald-50 border-emerald-200' 
                                      : 'text-gray-600 bg-gray-100 border-gray-200'
                                  }`}>
                                    {sa.status === 'active' ? 'Active' : 'Inactive'}
                                  </span>
                                  <button
                                    onClick={() => setStatusConfirm(sa)}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors ${sa.status !== 'active'
                                      ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                                      : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}
                                  >
                                    {sa.status !== 'active' ? <Lock size={14} /> : <Unlock size={14} />}
                                    {sa.status !== 'active' ? 'Enable Access' : 'Disable Access'}
                                  </button>
                                </div>
                              </div>

                              {sa.agent_id && (
                                <div>
                                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">Agent Location</p>
                                  <div className="flex items-center gap-1.5 text-xs text-gray-600 font-semibold">
                                    <MapPin size={13} className="text-gray-400" />
                                    {[sa.agent_id.city, sa.agent_id.state, sa.agent_id.country].filter(Boolean).join(', ')}
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="mt-4 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-2">
                              <button
                                onClick={() => navigate(`/agents/view/${sa.agent_id?._id}`)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-blue-200 bg-white text-blue-700 hover:bg-blue-50 text-xs font-semibold transition-colors"
                              >
                                <ExternalLink size={14} />
                                View Full Profile
                              </button>
                              <button
                                onClick={() => setDeleteConfirm(sa)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-red-200 bg-white text-red-700 hover:bg-red-50 text-xs font-semibold transition-colors"
                              >
                                <Trash2 size={14} />
                                Delete Member
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="px-6 py-16 text-center">
                    <div className="flex flex-col items-center">
                      <Users size={48} className="text-gray-200 mb-3" />
                      <p className="text-gray-500 font-medium">No sub-agents found matching your criteria.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Section */}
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

      {/* Status Toggle Confirmation */}
      <AlertDialog open={!!statusConfirm} onOpenChange={() => setStatusConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Change Account Access</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to {statusConfirm?.status === 'active' ? 'deactivate' : 'activate'} the account for <strong>{statusConfirm?.firstName} {statusConfirm?.lastName}</strong>?
              This will control their ability to log into the agent portal.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleToggleStatus} className="bg-blue-600 hover:bg-blue-700 text-white">
              Confirm Change
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-red-600">Delete Sub Agent</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteConfirm?.firstName} {deleteConfirm?.lastName}</strong>? 
              This action cannot be undone. All assigned students will remain but the staff account will be removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteStaff} className="bg-red-600 hover:bg-red-700 text-white">
              Delete Forever
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default SubAgentList;
