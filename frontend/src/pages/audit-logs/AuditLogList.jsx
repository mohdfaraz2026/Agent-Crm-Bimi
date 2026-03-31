import React, { useState, useEffect } from 'react';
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

  const actionTypes = ['LOGIN', 'LOGOUT', 'CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'REJECT', 'STATUS_CHANGE'];
  const roleTypes = ['ADMIN', 'SUPER_ADMIN', 'AGENT', 'STUDENT'];
  const entityTypes = [
    'User', 'Agent', 'Student', 'Application', 'Payout', 'Commission',
    'Event', 'EmailSchedule', 'EmailHistory', 'Term', 'OTP', 'Notification'
  ];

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
  }, [filters.page, filters.userRole, filters.action, filters.entityType, filters.startDate, filters.endDate]);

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
    };
    return colors[role] || 'bg-gray-100 text-gray-800';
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

  const handleClearLogs = async () => {
    try {
      setLoading(true);
      await auditLogService.clearLogs();
      success('All audit logs have been cleared');
      setShowClearConfirm(false);
      fetchLogs();
    } catch (err) {
      showError('Failed to clear audit logs');
      console.error(err);
    } finally {
      setLoading(false);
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
    e.preventDefault();
    setFilters(prev => ({ ...prev, page: 1 }));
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
      <div className="mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-3">
          <div className="flex items-center">
            <div className="w-10 h-10 sm:w-12 sm:h-12 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-200 mr-4 shrink-0">
              <Shield size={24} />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Audit Logs</h1>
              <p className="text-xs sm:text-sm font-medium text-slate-500 mt-0.5">Monitor all system activities and administrative actions</p>
            </div>
          </div>
          <button
            onClick={() => setShowClearConfirm(true)}
            disabled={loading || logs.length === 0}
            className="flex items-center justify-center px-5 py-2.5 bg-red-600 text-white rounded-xl hover:bg-red-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed text-sm font-bold shadow-md shadow-red-200 active:scale-95"
          >
            <Trash2 className="w-4 h-4 mr-2" />
            Clear System Logs
          </button>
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
              onClick={handleClearLogs}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-6">
          {/* Search Term */}
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
              Search Actor
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="Name or email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all text-sm font-medium text-slate-700"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          {/* Role Filter */}
          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
              User Role
            </label>
            <select
              value={filters.userRole}
              onChange={(e) => handleFilterChange('userRole', e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all text-sm font-medium text-slate-700"
            >
              <option value="">All Roles</option>
              {roleTypes.map(role => (
                <option key={role} value={role}>{role.replace('_', ' ')}</option>
              ))}
            </select>
          </div>

          {/* Action Filter */}
          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
              Action Type
            </label>
            <select
              value={filters.action}
              onChange={(e) => handleFilterChange('action', e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all text-sm font-medium text-slate-700"
            >
              <option value="">All Actions</option>
              {actionTypes.map(action => (
                <option key={action} value={action}>{action.replace('_', ' ')}</option>
              ))}
            </select>
          </div>

          {/* Entity Type Filter */}
          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
              Module
            </label>
            <select
              value={filters.entityType}
              onChange={(e) => handleFilterChange('entityType', e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all text-sm font-medium text-slate-700"
            >
              <option value="">All Modules</option>
              {entityTypes.map(type => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>

          {/* Start Date */}
          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
              From Date
            </label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all text-sm font-medium text-slate-700"
            />
          </div>

          {/* End Date */}
          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
              To Date
            </label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all text-sm font-medium text-slate-700"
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

      {/* Logs Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto h-[600px] relative">
          <table className="w-full text-left border-collapse min-w-[1000px]">
            <thead className="bg-slate-50/50 sticky top-0 z-10 backdrop-blur-md">
              <tr className="border-b border-slate-100">
                <th className="px-6 py-5 text-xs font-black text-slate-400 uppercase tracking-widest">Timestamp</th>
                <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase tracking-widest">User / Actor</th>
                <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase tracking-widest">Role</th>
                <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase tracking-widest">Action</th>
                <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase tracking-widest">Module</th>
                <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase tracking-widest">Summary</th>
                <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase tracking-widest">IP Address</th>
                <th className="px-6 py-4 text-right text-xs font-black text-slate-400 uppercase tracking-widest">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {logs.length > 0 ? (
                logs.map((log) => (
                  <tr key={log._id} className="hover:bg-indigo-50/20 transition-colors group">
                    <td className="px-6 py-5 whitespace-nowrap text-[13px] font-bold text-slate-500">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-slate-300" />
                        {formatDate(log.createdAt)}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500 font-black text-[10px]">
                          {getActorName(log).substring(0, 2).toUpperCase()}
                        </div>
                        <span className="text-sm font-bold text-slate-700">
                          {getActorName(log)}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 text-[10px] font-black uppercase tracking-wider rounded-lg ${getRoleBadgeColor(log.userRole)} shadow-sm`}>
                        {log.userRole || 'SYSTEM'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 text-[10px] font-black uppercase tracking-wider rounded-lg ${getActionBadgeColor(log.action)} shadow-sm`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs font-bold text-slate-500 italic">
                      {log.entityType || 'CORE'}
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600 max-w-xs truncate font-medium">
                      {log.description || (
                        <span className="text-slate-300 italic text-[11px] font-normal">
                          {log.action === 'LOGIN' ? 'Session started' : log.action === 'LOGOUT' ? 'Session ended' : 'Automated action'}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-[11px] font-mono font-bold text-slate-400">
                      {log.ipAddress || '—'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <button
                        onClick={() => {
                          setSelectedLog(log);
                          setShowDetails(true);
                          setShowDeveloperData(false); // Reset on open
                        }}
                        className="px-4 py-1.5 bg-white border border-slate-200 text-indigo-600 hover:bg-indigo-600 hover:text-white rounded-lg text-xs font-black uppercase tracking-widest transition-all shadow-sm active:scale-95"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" className="px-6 py-24 text-center">
                    <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 border border-slate-100 shadow-inner">
                      <FileText className="w-10 h-10 text-slate-200" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-800">No History Found</h3>
                    <p className="text-sm text-slate-400 font-medium">There are no audit records matching your current filter set.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="bg-slate-50/50 px-6 py-4 border-t border-slate-100">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                Showing <span className="text-slate-900">{(pagination.page - 1) * pagination.limit + 1}</span> to{' '}
                <span className="text-slate-900">
                  {Math.min(pagination.page * pagination.limit, pagination.totalItems)}
                </span>{' '}
                / <span className="text-slate-900">{pagination.totalItems}</span> Records
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handlePageChange(pagination.page - 1)}
                  disabled={pagination.page === 1}
                  className={`p-2 rounded-xl border transition-all ${pagination.page === 1
                    ? 'opacity-40 cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400'
                    : 'hover:bg-white cursor-pointer bg-slate-50 border-slate-200 text-slate-700 hover:shadow-md'
                    }`}
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="px-6 py-2 bg-indigo-600 text-white rounded-xl text-sm font-black shadow-lg shadow-indigo-100 min-w-[50px] text-center">
                  {pagination.page}
                </div>
                <button
                  onClick={() => handlePageChange(pagination.page + 1)}
                  disabled={pagination.page === pagination.totalPages}
                  className={`p-2 rounded-xl border transition-all ${pagination.page === pagination.totalPages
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
      </div>

      {/* Details Modal */}
      {showDetails && selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-300 border border-slate-200">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg shadow-inner ${getActionBadgeColor(selectedLog.action)}`}>
                  <Activity className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900">Activity Inspection</h3>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{selectedLog.action} Record ID: {selectedLog._id.slice(-8)}</p>
                </div>
              </div>
              <button
                onClick={() => setShowDetails(false)}
                className="text-slate-400 hover:text-slate-600 transition-all p-2 hover:bg-slate-50 rounded-full"
              >
                <X size={24} />
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-8">
              {/* Basic Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">Performed By</span>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-black text-xs">
                      {getActorName(selectedLog).substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <span className="text-[15px] font-black text-slate-800 block leading-tight">{getActorName(selectedLog)}</span>
                      <span className="text-[11px] font-bold text-indigo-500 uppercase tracking-wider">{selectedLog.userRole || 'SYSTEM ROLE'}</span>
                    </div>
                  </div>
                </div>
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">Security Context</span>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                      <span>Address:</span>
                      <span className="font-mono text-slate-900">{selectedLog.ipAddress || 'UNAVAILABLE'}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                      <span>Occurred:</span>
                      <span className="text-slate-900">{formatDate(selectedLog.createdAt)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Description */}
              {selectedLog.description && (
                <div>
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2 px-1">Summary Description</span>
                  <div className="bg-slate-900 p-5 rounded-2xl border-l-[6px] border-indigo-500 shadow-xl">
                    <p className="text-[15px] text-indigo-200 font-medium leading-relaxed italic">"{selectedLog.description}"</p>
                  </div>
                </div>
              )}

              {/* Data Comparison */}
              <div className="space-y-6">
                {(selectedLog.oldValues && Object.keys(selectedLog.oldValues).length > 0) || 
                 (selectedLog.newValues && Object.keys(selectedLog.newValues).length > 0) ? (
                  <div className="space-y-4">
                    <button
                      onClick={() => setShowDeveloperData(!showDeveloperData)}
                      className="flex items-center justify-between w-full p-4 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-2xl transition-all group"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition-all">
                          {showDeveloperData ? <EyeOff size={20} /> : <Eye size={20} />}
                        </div>
                        <div className="text-left">
                          <span className="text-sm font-black text-slate-800 block">Technical Data</span>
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Raw object differences & states</span>
                        </div>
                      </div>
                      <div className={`px-4 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${showDeveloperData ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100' : 'bg-white border border-slate-200 text-slate-500'}`}>
                        {showDeveloperData ? 'Hide Details' : 'Show Details'}
                      </div>
                    </button>

                    {showDeveloperData && (
                      <div className="space-y-6 pt-2 animate-in slide-in-from-top-4 duration-300">
                        {selectedLog.oldValues && Object.keys(selectedLog.oldValues).length > 0 && (
                          <div>
                            <div className="flex items-center gap-2 mb-2 px-1 text-red-500">
                              <Trash2 size={12} />
                              <span className="text-[10px] font-black uppercase tracking-widest">Previous State (Deletion/Update Source)</span>
                            </div>
                            <pre className="bg-slate-50 text-slate-800 p-5 rounded-2xl text-[11px] overflow-x-auto font-mono leading-relaxed border border-red-50 shadow-inner">
                              {JSON.stringify(selectedLog.oldValues, null, 2)}
                            </pre>
                          </div>
                        )}

                        {selectedLog.newValues && Object.keys(selectedLog.newValues).length > 0 && (
                          <div>
                            <div className="flex items-center gap-2 mb-2 px-1 text-emerald-500">
                              <Check size={12} />
                              <span className="text-[10px] font-black uppercase tracking-widest">Modified State (Final Result)</span>
                            </div>
                            <pre className="bg-slate-900 text-emerald-200 p-5 rounded-2xl text-[11px] overflow-x-auto font-mono leading-relaxed shadow-2xl">
                              {JSON.stringify(selectedLog.newValues, null, 2)}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-12 bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
                    <Activity className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                    <h4 className="text-sm font-black text-slate-800 uppercase tracking-widest">Flat Intelligence Record</h4>
                    <p className="text-xs text-slate-400 font-medium mt-1">No low-level object diffs were recorded for this transaction.</p>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-5 border-t border-slate-100 bg-white flex justify-end">
              <button
                onClick={() => setShowDetails(false)}
                className="w-full sm:w-auto px-10 py-3 bg-slate-900 text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-slate-800 transition-all shadow-xl shadow-slate-200 active:scale-95"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AuditLogList;
