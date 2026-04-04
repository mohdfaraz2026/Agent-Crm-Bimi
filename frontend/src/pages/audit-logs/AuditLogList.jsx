import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import auditLogService from '../../services/auditLogService';
import {
  Shield,
  Filter,
  Calendar,
  User,
  Activity,
  ChevronLeft,
  ChevronRight,
  FileText,
  Search,
  Download,
  Trash2,
  X,
  Check,
  Eye,
  EyeOff,
  Settings,
  AlertTriangle,
} from 'lucide-react';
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
import PageHeader from '../../components/layout/PageHeader';

const AuditLogList = () => {
  const { success, error: showError } = useToast();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [filters, setFilters] = useState({
    userRole: '',
    action: '',
    entityType: '',
    startDate: '',
    endDate: '',
    page: 1,
    limit: 20,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    totalItems: 0,
    totalPages: 0,
  });
  const [selectedLog, setSelectedLog] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showDeveloperData, setShowDeveloperData] = useState(false);
  const [showMaintenance, setShowMaintenance] = useState(false);
  const [maintenanceDays, setMaintenanceDays] = useState('90');
  const [maintenanceLoading, setMaintenanceLoading] = useState(false);

  const { user } = useSelector(state => state.auth);
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const actionTypes = ['LOGIN', 'LOGOUT', 'CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'REJECT', 'STATUS_CHANGE'];
  const roleTypes = ['SUPER_ADMIN', 'ADMIN', 'COUNSELLOR', 'AGENT', 'AGENT_STAFF', 'STUDENT'];
  const entityTypes = [
    'User', 'Agent', 'AgentStaff', 'Counsellor', 'Student', 'Application', 
    'Payout', 'Commission', 'Event', 'EmailSchedule', 'EmailHistory', 
    'OTP', 'Notification', 'Term', 'Settings', 'Course', 'University',
    'Brochure', 'CustomProgram', 'Inquiry'
  ];

  const limits = [10, 20, 50, 100];

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const params = { ...filters, searchTerm };
      // Remove empty filters
      Object.keys(params).forEach(key => {
        if (params[key] === '') delete params[key];
      });

      const response = await auditLogService.getLogs(params);
      console.log('Audit Logs Response:', response);
      console.log('Pagination:', response.pagination);
      console.log('First Log:', response.data?.[0]);

      setLogs(response.data || []);

      // Fix pagination - backend returns 'total' not 'totalItems'
      const paginationData = {
        page: response.pagination?.page || 1,
        limit: response.pagination?.limit || 20,
        totalItems: response.pagination?.total || response.pagination?.totalItems || 0,
        totalPages: response.pagination?.totalPages || 1,
      };
      setPagination(paginationData);
    } catch (err) {
      showError('Failed to load audit logs');
      console.error('Audit log error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [filters.page, filters.limit, filters.userRole, filters.action, filters.entityType, filters.startDate, filters.endDate]);

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value, page: 1 }));
  };

  const handleApplyFilters = () => {
    fetchLogs();
  };

  const handlePageChange = (newPage) => {
    setFilters(prev => ({ ...prev, page: newPage }));
  };

  const getActionBadgeColor = (action) => {
    const colors = {
      LOGIN: 'bg-blue-100 text-blue-800',
      LOGOUT: 'bg-gray-100 text-gray-800',
      CREATE: 'bg-green-100 text-green-800',
      UPDATE: 'bg-yellow-100 text-yellow-800',
      DELETE: 'bg-red-100 text-red-800',
      APPROVE: 'bg-emerald-100 text-emerald-800',
      REJECT: 'bg-orange-100 text-orange-800',
      STATUS_CHANGE: 'bg-purple-100 text-purple-800',
    };
    return colors[action] || 'bg-gray-100 text-gray-800';
  };

  const getRoleBadgeColor = (role) => {
    const colors = {
      SUPER_ADMIN: 'bg-red-100 text-red-800',
      ADMIN: 'bg-indigo-100 text-indigo-800',
      AGENT: 'bg-cyan-100 text-cyan-800',
      AGENT_STAFF: 'bg-emerald-100 text-emerald-800',
      COUNSELLOR: 'bg-purple-100 text-purple-800',
      STUDENT: 'bg-orange-100 text-orange-800',
    };
    return colors[role] || 'bg-gray-100 text-gray-800';
  };

  const getPageNumbers = () => {
    const total = pagination.totalPages;
    const current = pagination.page;
    const pages = [];

    if (total <= 7) {
      for (let i = 1; i <= total; i++) pages.push(i);
    } else {
      pages.push(1);
      if (current > 4) pages.push('...');
      
      const start = Math.max(2, current - 2);
      const end = Math.min(total - 1, current + 2);
      
      for (let i = start; i <= end; i++) {
        if (!pages.includes(i)) pages.push(i);
      }
      
      if (current < total - 3) pages.push('...');
      if (!pages.includes(total)) pages.push(total);
    }
    return pages;
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleClearLogs = async (olderThan = null) => {
    try {
      setMaintenanceLoading(true);
      const response = await auditLogService.clearLogs(olderThan);
      success(response.message || 'Audit logs cleared successfully');
      setShowClearConfirm(false);
      setShowMaintenance(false);
      fetchLogs();
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to clear audit logs');
      console.error(err);
    } finally {
      setMaintenanceLoading(false);
    }
  };

  const handleExportCSV = () => {
    if (logs.length === 0) return;

    const headers = ['Timestamp', 'User', 'Role', 'Action', 'Entity', 'Details', 'IP Address'];
    const csvRows = [headers.join(',')];

    logs.forEach(log => {
      const row = [
        `"${formatDate(log.createdAt)}"`,
        `"${getActorName(log)}"`,
        `"${log.userRole || 'N/A'}"`,
        `"${log.action}"`,
        `"${log.entityType || 'N/A'}"`,
        `"${log.description || ''}"`,
        `"${log.ipAddress || 'N/A'}"`
      ];
      csvRows.push(row.join(','));
    });

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('hidden', '');
    a.setAttribute('href', url);
    a.setAttribute('download', `audit_logs_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSearch = (e) => {
    if (e) e.preventDefault();
    setFilters(prev => ({ ...prev, page: 1 }));
    // fetchLogs will be called by useEffect due to the manual fetch call if page was 1
    // or automatically if filters change. To be safe, we call it if searchTerm is unchanged
    // but we want to force refresh.
    fetchLogs();
  };

  const getActorName = (log) => {
    // User/Admin
    if (log.userName) return log.userName;
    if (log.userId?.name) return log.userId.name;
    if (log.userId?.email) return log.userId.email;

    // Agent
    if (log.agentName) return log.agentName;
    if (log.agentId) {
      if (log.agentId.firstName || log.agentId.lastName) {
        return `${log.agentId.firstName || ''} ${log.agentId.lastName || ''}`.trim();
      }
      return log.agentId.name || log.agentId.email;
    }

    // Student
    if (log.studentName) return log.studentName;
    if (log.studentId) {
      if (log.studentId.firstName || log.studentId.lastName) {
        return `${log.studentId.firstName || ''} ${log.studentId.lastName || ''}`.trim();
      }
      return log.studentId.name || log.studentId.email;
    }

    return 'System';
  };

  if (loading && logs.length === 0) {
    return (
      <div className="p-6 flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 bg-slate-50 min-h-screen pb-20">
      {/* Page Header */}
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Audit Logs' }
        ]}
      />

      {/* Header Section */}
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-md shadow-indigo-100 shrink-0">
              <Shield size={24} />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Audit Logs</h1>
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">System Activity & Security Trail</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isSuperAdmin && (
              <button
                onClick={() => setShowMaintenance(true)}
                className="flex items-center gap-2 px-5 py-2.5 bg-slate-800 text-white rounded-xl hover:bg-slate-700 transition-all font-bold text-xs uppercase tracking-wider shadow-sm active:scale-95"
              >
                <Settings className="w-4 h-4" />
                Maintenance
              </button>
            )}

            <button
              onClick={() => setShowClearConfirm(true)}
              disabled={loading || logs.length === 0}
              className="flex items-center justify-center px-5 py-2.5 bg-red-600 text-white rounded-xl hover:bg-red-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed text-xs font-bold uppercase tracking-wider shadow-sm active:scale-95"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Clear Logs
            </button>
          </div>
        </div>
      </div>

      <AlertDialog open={showClearConfirm} onOpenChange={setShowClearConfirm}>
        <AlertDialogContent className="rounded-2xl border-none shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-bold text-slate-900">Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-500 font-medium pt-2">
              This action cannot be undone. This will permanently delete all audit log records
              from the system database.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 mt-4">
            <AlertDialogCancel className="rounded-xl border-slate-200 font-bold text-slate-600">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => handleClearLogs()}
              className="bg-red-600 hover:bg-red-700 rounded-xl font-bold text-white shadow-lg shadow-red-100"
            >
              Confirm Clear
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Filters Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-6 mb-8">
        <div className="flex items-center gap-2 mb-6 pb-4 border-b border-slate-50">
          <Filter className="w-5 h-5 text-indigo-600" />
          <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest">Activity Filters</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {/* Search Term */}
          <div className="sm:col-span-2 lg:col-span-1 xl:col-span-1">
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 px-1">
              Search Actor
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="Name or email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all text-xs font-medium text-slate-700"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          {/* Role Filter */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 px-1">
              User Role
            </label>
            <select
              value={filters.userRole}
              onChange={(e) => handleFilterChange('userRole', e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 text-xs font-medium text-slate-700 cursor-pointer"
            >
              <option value="">All Roles</option>
              {roleTypes.map(role => (
                <option key={role} value={role}>{role.replace('_', ' ')}</option>
              ))}
            </select>
          </div>

          {/* Action Filter */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 px-1">
              Action Type
            </label>
            <select
              value={filters.action}
              onChange={(e) => handleFilterChange('action', e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 text-xs font-medium text-slate-700 cursor-pointer"
            >
              <option value="">All Actions</option>
              {actionTypes.map(action => (
                <option key={action} value={action}>{action.replace('_', ' ')}</option>
              ))}
            </select>
          </div>

          {/* Module Filter */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 px-1">
              Module
            </label>
            <select
              value={filters.entityType}
              onChange={(e) => handleFilterChange('entityType', e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 text-xs font-medium text-slate-700 cursor-pointer"
            >
              <option value="">All Modules</option>
              {entityTypes.map(type => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>

          {/* Start Date */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 px-1">
              From Date
            </label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 text-xs font-medium text-slate-700"
            />
          </div>

          {/* End Date */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 px-1">
              To Date
            </label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 text-xs font-medium text-slate-700"
            />
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row justify-between items-center mt-8 gap-4 border-t border-slate-50 pt-6">
          <button
            onClick={handleExportCSV}
            disabled={logs.length === 0}
            className="w-full sm:w-auto flex items-center justify-center px-6 py-2.5 border border-slate-300 text-slate-600 rounded-xl hover:bg-slate-50 transition-all text-sm font-bold disabled:opacity-50"
          >
            <Download className="w-4 h-4 mr-2" />
            Export Audit Data
          </button>

          <button
            onClick={handleApplyFilters}
            className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 text-white px-10 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-indigo-100 flex items-center justify-center active:scale-95"
          >
            <Search className="w-4 h-4 mr-2" />
            Apply Filters
          </button>
        </div>
      </div>

      {/* Logs Display Section */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-8">
        {/* Desktop View (Table) */}
        <div className="hidden lg:block overflow-x-auto h-[600px] relative">
          <table className="w-full text-left border-collapse min-w-[1000px]">
            <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200">
              <tr>
                <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Timestamp</th>
                <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-wider">User / Actor</th>
                <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Role</th>
                <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Action</th>
                <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Module</th>
                <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Summary</th>
                <th className="px-6 py-4 text-right text-[10px] font-bold text-slate-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length > 0 ? (
                logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-50 transition-colors group">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-xs font-medium text-slate-600">{formatDate(log.createdAt)}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded bg-slate-100 flex items-center justify-center text-slate-600 font-bold text-[10px]">
                          {getActorName(log).substring(0, 2).toUpperCase()}
                        </div>
                        <span className="text-xs font-bold text-slate-700">{getActorName(log)}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 text-[9px] font-bold uppercase rounded ${getRoleBadgeColor(log.userRole)}`}>
                        {log.userRole || 'SYSTEM'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 text-[9px] font-bold uppercase rounded ${getActionBadgeColor(log.action)}`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">{log.entityType || 'CORE'}</span>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-xs text-slate-600 line-clamp-1 max-w-xs">{log.description || 'System activity tracked'}</p>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <button
                        onClick={() => {
                          setSelectedLog(log);
                          setShowDetails(true);
                          setShowDeveloperData(false);
                        }}
                        className="px-3 py-1 bg-white border border-slate-200 text-slate-600 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all"
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))
              ) : null}
            </tbody>
          </table>
        </div>

        {/* Mobile View (Simple Cards) */}
        <div className="lg:hidden divide-y divide-slate-100">
          {logs.length > 0 ? (
            logs.map((log) => (
              <div 
                key={log._id} 
                className="p-4 active:bg-slate-50 transition-colors"
                onClick={() => {
                  setSelectedLog(log);
                  setShowDetails(true);
                  setShowDeveloperData(false);
                }}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">{formatDate(log.createdAt)}</span>
                  <span className={`px-2 py-0.5 text-[8px] font-bold uppercase rounded ${getActionBadgeColor(log.action)}`}>
                    {log.action}
                  </span>
                </div>
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-7 h-7 rounded bg-slate-100 flex items-center justify-center text-slate-600 font-bold text-[9px]">
                    {getActorName(log).substring(0, 2).toUpperCase()}
                  </div>
                  <h4 className="text-xs font-bold text-slate-800">{getActorName(log)}</h4>
                </div>
                <p className="text-[11px] text-slate-500 line-clamp-2 italic">"{log.description || 'System activity tracked'}"</p>
              </div>
            ))
          ) : (
            <div className="py-20 text-center">
              <FileText className="w-10 h-10 text-slate-200 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-800">No History Found</h3>
              <p className="text-xs text-slate-400">Try adjusting your filters.</p>
            </div>
          )}
        </div>
      </div>

        {/* Pagination */}
        {logs.length > 0 && (
          <div className="bg-slate-50/50 px-6 py-4 border-t border-slate-100">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-6">
                <div className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                  Showing <span className="text-slate-900">{pagination.totalItems === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}</span> to{' '}
                  <span className="text-slate-900">
                    {Math.min(pagination.page * pagination.limit, pagination.totalItems)}
                  </span>{' '}
                  / <span className="text-slate-900">{pagination.totalItems}</span> Records
                </div>
                
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Show:</span>
                  <select
                    value={filters.limit}
                    onChange={(e) => {
                      setFilters(prev => ({ ...prev, limit: parseInt(e.target.value), page: 1 }));
                    }}
                    className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
                  >
                    {limits.map(l => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handlePageChange(pagination.page - 1)}
                  disabled={pagination.page <= 1}
                  className={`p-2 rounded-xl border transition-all ${pagination.page <= 1
                    ? 'opacity-40 cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400'
                    : 'hover:bg-white cursor-pointer bg-slate-50 border-slate-200 text-slate-700 hover:shadow-md'
                    }`}
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                
                <div className="hidden sm:flex items-center gap-1.5">
                  {getPageNumbers().map((p, idx) => (
                    <React.Fragment key={idx}>
                      {p === '...' ? (
                        <span className="px-3 py-2 text-slate-400 font-bold">...</span>
                      ) : (
                        <button
                          onClick={() => handlePageChange(p)}
                          className={`px-4 py-2 rounded-xl text-sm font-black transition-all ${
                            pagination.page === p
                              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100 scale-105'
                              : 'bg-white border border-slate-200 text-slate-600 hover:border-indigo-500 hover:text-indigo-600'
                          }`}
                        >
                          {p}
                        </button>
                      )}
                    </React.Fragment>
                  ))}
                </div>

                {/* Mobile version of page indicator */}
                <div className="sm:hidden px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-black">
                  {pagination.page} / {pagination.totalPages}
                </div>

                <button
                  onClick={() => handlePageChange(pagination.page + 1)}
                  disabled={pagination.page >= pagination.totalPages}
                  className={`p-2 rounded-xl border transition-all ${pagination.page >= pagination.totalPages
                    ? 'opacity-40 cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400'
                    : 'hover:bg-white cursor-pointer bg-slate-50 border-slate-200 text-slate-700 hover:shadow-md'
                    }`}
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Details Modal */}
      {showDetails && selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 border border-slate-200">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${getActionBadgeColor(selectedLog.action)}`}>
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-800">Log Details</h3>
                  <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Transaction ID: {selectedLog._id.slice(-8)}</p>
                </div>
              </div>
              <button
                onClick={() => setShowDetails(false)}
                className="text-slate-400 hover:text-slate-600 p-2 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="bg-slate-50 p-4 rounded-lg border border-slate-100">
                <p className="text-sm font-medium text-slate-600 leading-relaxed italic">
                  "{selectedLog.description || 'System recorded activity'}"
                </p>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Actor</span>
                  <p className="text-sm font-bold text-slate-700">{getActorName(selectedLog)}</p>
                  <p className="text-[10px] font-bold text-indigo-600 uppercase">{selectedLog.userRole || 'SYSTEM'}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Timestamp</span>
                  <p className="text-sm font-medium text-slate-700">{formatDate(selectedLog.createdAt)}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Module</span>
                  <p className="text-[11px] font-bold text-slate-700 uppercase tracking-widest">{selectedLog.entityType || 'CORE'}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">IP Origin</span>
                  <p className="text-sm font-mono text-slate-500">{selectedLog.ipAddress || 'Internal'}</p>
                </div>
              </div>

              {/* Data Comparison */}
              <div className="space-y-4 pt-4 border-t border-slate-100">
                {(selectedLog.oldValues && Object.keys(selectedLog.oldValues).length > 0) || 
                 (selectedLog.newValues && Object.keys(selectedLog.newValues).length > 0) ? (
                  <div className="space-y-4">
                    <button
                      onClick={() => setShowDeveloperData(!showDeveloperData)}
                      className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                    >
                      {showDeveloperData ? <EyeOff size={14} /> : <Eye size={14} />}
                      {showDeveloperData ? 'Hide technical data' : 'Show technical data'}
                    </button>

                    {showDeveloperData && (
                      <div className="space-y-4 animate-in fade-in duration-300">
                        {selectedLog.oldValues && Object.keys(selectedLog.oldValues).length > 0 && (
                          <div>
                            <span className="text-[9px] font-bold text-red-500 uppercase block mb-1">Previous Values</span>
                            <pre className="bg-slate-50 text-[10px] p-4 rounded-lg overflow-x-auto border border-slate-200">
                              {JSON.stringify(selectedLog.oldValues, null, 2)}
                            </pre>
                          </div>
                        )}
                        {selectedLog.newValues && Object.keys(selectedLog.newValues).length > 0 && (
                          <div>
                            <span className="text-[9px] font-bold text-emerald-600 uppercase block mb-1">New Values</span>
                            <pre className="bg-slate-50 text-[10px] p-4 rounded-lg overflow-x-auto border border-slate-200">
                              {JSON.stringify(selectedLog.newValues, null, 2)}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button
                onClick={() => setShowDetails(false)}
                className="px-6 py-2 bg-slate-800 text-white rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-slate-700 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Maintenance Modal */}
      {showMaintenance && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200 border border-slate-200">
            <div className="p-6">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
                  <Settings className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-800">Log Maintenance</h3>
                  <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Cleanup Tool</p>
                </div>
              </div>

              <div className="space-y-4 mb-8">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1 px-1">Retention Policy</label>
                  <select 
                    value={maintenanceDays}
                    onChange={(e) => setMaintenanceDays(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs font-bold text-slate-800 outline-none"
                  >
                    <option value="30">Clear logs older than 30 days</option>
                    <option value="90">Clear logs older than 90 days</option>
                    <option value="180">Clear logs older than 180 days</option>
                    <option value="all">Full system clear (All logs)</option>
                  </select>
                </div>

                <div className="p-3 bg-amber-50 rounded-lg border border-amber-100 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <p className="text-[10px] font-medium text-amber-800">
                    Warning: Manual cleanup is permanent and cannot be undone. 6-month automated cleanup is active globally.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  disabled={maintenanceLoading}
                  onClick={() => handleClearLogs(maintenanceDays === 'all' ? null : maintenanceDays)}
                  className={`w-full py-3 rounded-lg font-bold text-xs uppercase tracking-wider transition-all active:scale-[0.98] ${
                    maintenanceDays === 'all' 
                      ? 'bg-red-600 text-white hover:bg-red-700' 
                      : 'bg-indigo-600 text-white hover:bg-indigo-700'
                  }`}
                >
                  {maintenanceLoading ? 'Processing...' : 'Run Cleanup'}
                </button>
                <button
                  onClick={() => setShowMaintenance(false)}
                  className="w-full py-2 text-slate-400 hover:text-slate-600 font-bold text-[10px] uppercase tracking-wider"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AuditLogList;
