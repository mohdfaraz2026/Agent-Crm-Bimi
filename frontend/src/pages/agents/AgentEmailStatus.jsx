import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3, RefreshCw, ChevronDown, ChevronUp, CheckCircle2,
  Clock, XCircle, AlertTriangle, ArrowLeft, FileText, Mail,
  Loader2, User, RotateCcw, Info
} from 'lucide-react';
import agentService from '../../services/agentService';
import PageHeader from '../../components/layout/PageHeader';
import { useToast } from '../../components/ui/toast';

// ─── Helpers ─────────────────────────────────────────────────────────────────
const fmtDate = (d) =>
  d ? new Date(d).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  }) : '—';

const STATUS_META = {
  processing:              { label: 'Processing',           color: 'text-blue-700 bg-blue-50 border-blue-200' },
  completed:               { label: 'Completed',            color: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  completed_with_failures: { label: 'Completed w/ Errors',  color: 'text-amber-700 bg-amber-50 border-amber-200' },
  failed:                  { label: 'Failed',               color: 'text-red-700 bg-red-50 border-red-200' },
};

// ─── Agent row (sent/pending) ─────────────────────────────────────────────────
const AgentRow = ({ rec, color }) => (
  <div className={`flex items-start gap-3 px-3 py-2.5 rounded-lg border ${color} mb-1.5`}>
    <div className="w-8 h-8 rounded-full bg-white border border-gray-200 flex items-center justify-center shrink-0">
      <User size={14} className="text-gray-400" />
    </div>
    <div className="min-w-0 flex-1">
      <p className="text-sm font-semibold text-gray-800 truncate">{rec.name || rec.email}</p>
      <p className="text-xs text-gray-500 truncate">{rec.email}</p>
      {rec.processedAt && (
        <p className="text-[11px] text-gray-400 mt-1">{fmtDate(rec.processedAt)}</p>
      )}
    </div>
  </div>
);

// ─── Failed agent row with expandable logs & resend ──────────────────────────
const FailedAgentRow = ({ rec, onResend, resending }) => {
  const [showLogs, setShowLogs] = useState(false);
  const errorMsg = rec.errorMessage || rec.error || 'No error details available.';
  const isTimeout = errorMsg.toLowerCase().includes('timeout');

  return (
    <div className="border border-red-100 rounded-lg overflow-hidden mb-2">
      <div className="w-full flex flex-col gap-2 px-3 py-2.5 bg-red-50 transition-colors text-left">
        <div className="flex items-start gap-2 min-w-0">
          <div className="w-8 h-8 rounded-full bg-white border border-red-200 flex items-center justify-center shrink-0">
            <User size={14} className="text-red-400" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-red-800 truncate">{rec.name || rec.email}</p>
            <p className="text-xs text-red-600 truncate">{rec.email}</p>
            {isTimeout && (
              <span className="inline-flex mt-1 px-1.5 py-0.5 bg-amber-100 text-amber-700 text-[10px] font-bold rounded uppercase items-center gap-1">
                <Clock size={10} /> Timeout
              </span>
            )}
          </div>
        </div>
        
        <div className="grid grid-cols-2 sm:flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLogs((o) => !o)}
            className={`col-span-1 sm:col-auto justify-center flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold rounded-lg border transition-all ${
              showLogs 
                ? 'bg-red-100 text-red-800 border-red-200 shadow-inner' 
                : 'bg-white text-red-600 border-red-200 hover:bg-red-50 shadow-sm'
            }`}
          >
            <FileText size={14} />
            {showLogs ? 'Hide Logs' : 'View Logs'}
          </button>
          
          <button
            type="button"
            onClick={() => onResend(rec.email)}
            disabled={resending}
            title="Resend email to this agent"
            className="col-span-1 sm:col-auto h-full sm:h-auto flex items-center justify-center p-1.5 bg-white border border-red-200 rounded-lg text-emerald-600 hover:bg-emerald-50 disabled:opacity-50 transition-colors shadow-sm"
          >
            {resending ? <Loader2 size={16} className="animate-spin" /> : <RotateCcw size={16} />}
          </button>
        </div>
      </div>
      
      {showLogs && (
        <div className="px-4 py-3 bg-white border-t border-red-100">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 mb-2">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide flex items-center gap-1.5">
              <Info size={12} className="text-red-400" />
              Failure Reason / Logs
            </p>
            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${isTimeout ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>
              {isTimeout ? 'SYSTEM_TIMEOUT' : 'MAIL_PROTOCOL_ERROR'}
            </span>
          </div>
          <pre className="text-xs text-red-700 bg-gray-50 border border-gray-100 rounded p-3 whitespace-pre-wrap break-all font-mono leading-relaxed">
            {errorMsg}
          </pre>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 mt-2">
            <p className="text-[11px] text-gray-400 italic">Logged at: {fmtDate(rec.processedAt)}</p>
            <p className="text-[10px] text-gray-500 font-medium">Verify credentials or check connection then resend.</p>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── Tab system for a job ─────────────────────────────────────────────────────
const TAB_LABELS = [
  { id: 'sent',    label: 'Sent',    icon: CheckCircle2 },
  { id: 'pending', label: 'Pending', icon: Clock },
  { id: 'failed',  label: 'Failed',  icon: XCircle },
];

const JobDetailTabs = ({ job, onResend, resendingEmails }) => {
  const [tab, setTab] = useState('sent');

  // Build per-recipient lists from the recipients array 
  const recipients = job.recipients || [];
  const sentList    = recipients.filter((r) => r.status === 'sent');
  const pendingList = recipients.filter((r) => r.status === 'pending');
  const failedList  = recipients.filter((r) => r.status === 'failed');

  // Fallback for old jobs
  const legacyFailures = (job.failures || []).map(f => ({ email: f.email, name: f.email, errorMessage: f.error, processedAt: f.at, status: 'failed' }));
  const finalFailedList = failedList.length > 0 ? failedList : legacyFailures;

  const tabCounts = {
    sent: job.sentCount,
    pending: job.pendingCount,
    failed: job.failedCount,
  };

  return (
    <div className="mt-4">
      {/* Tab headers */}
      <div className="flex gap-1 border-b border-gray-200 mb-3 overflow-x-auto pb-1">
        {TAB_LABELS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`shrink-0 flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors -mb-px ${
              tab === id
                ? id === 'sent'    ? 'border-emerald-500 text-emerald-700'
                : id === 'pending' ? 'border-amber-500 text-amber-700'
                :                    'border-red-500 text-red-700'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            <Icon size={14} />
            {label}
            <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
              tab === id
                ? id === 'sent'    ? 'bg-emerald-100 text-emerald-700'
                : id === 'pending' ? 'bg-amber-100 text-amber-700'
                :                    'bg-red-100 text-red-700'
                : 'bg-gray-100 text-gray-500'
            }`}>
              {tabCounts[id]}
            </span>
          </button>
        ))}
      </div>

      {/* Tab: Sent */}
      {tab === 'sent' && (
        <div>
          {sentList.length === 0 && job.sentCount === 0 ? (
            <p className="text-sm text-gray-400 italic py-4 text-center">No emails sent yet.</p>
          ) : sentList.length > 0 ? (
            <div className="max-h-64 overflow-y-auto pr-1">
              {sentList.map((rec, i) => (
                <AgentRow key={rec.email || i} rec={rec} color="bg-emerald-50 border-emerald-200" />
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">
              <CheckCircle2 size={18} className="text-emerald-500" />
              <div>
                <p className="text-sm font-bold text-emerald-800">
                  {job.sentCount} invitation email{job.sentCount !== 1 ? 's' : ''} sent successfully
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: Pending */}
      {tab === 'pending' && (
        <div>
          {pendingList.length === 0 && job.pendingCount === 0 ? (
            <div className="flex items-center gap-3 bg-gray-50 border border-gray-200 rounded-lg px-4 py-3">
              <CheckCircle2 size={18} className="text-gray-400" />
              <p className="text-sm text-gray-500 font-medium">All emails processed — no pending emails.</p>
            </div>
          ) : pendingList.length > 0 ? (
            <div>
              <div className="flex items-center gap-2 mb-2 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5">
                <Clock size={15} className="text-amber-500 animate-pulse shrink-0" />
                <p className="text-sm text-amber-700 font-medium">
                  {pendingList.length} email{pendingList.length !== 1 ? 's' : ''} being scheduled
                </p>
              </div>
              <div className="max-h-64 overflow-y-auto pr-1">
                {pendingList.map((rec, i) => (
                  <AgentRow key={rec.email || i} rec={rec} color="bg-amber-50 border-amber-100" />
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
              <Clock size={18} className="text-amber-500 animate-pulse" />
              <p className="text-sm font-bold text-amber-800">
                {job.pendingCount} email{job.pendingCount !== 1 ? 's' : ''} still pending
              </p>
            </div>
          )}
        </div>
      )}

      {/* Tab: Failed */}
      {tab === 'failed' && (
        <div>
          {finalFailedList.length === 0 && job.failedCount === 0 ? (
            <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">
              <CheckCircle2 size={18} className="text-emerald-500" />
              <p className="text-sm text-emerald-700 font-medium">No email failures — great!</p>
            </div>
          ) : (
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                <p className="text-xs text-gray-500 font-medium flex items-center gap-1.5">
                  <AlertTriangle size={12} className="text-red-500" />
                  View logs to analyze errors or resend emails.
                </p>
                {finalFailedList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onResend()}
                    disabled={resendingEmails}
                    className="w-full sm:w-auto justify-center sm:justify-start flex items-center gap-1.5 px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-bold hover:bg-red-700 disabled:opacity-50 transition-colors shadow-sm"
                  >
                    {resendingEmails ? <Loader2 size={12} className="animate-spin" /> : <RotateCcw size={12} />}
                    Resend All Failed
                  </button>
                )}
              </div>
              <div className="max-h-96 overflow-y-auto pr-1">
                {finalFailedList.map((rec, i) => (
                  <FailedAgentRow 
                    key={rec.email || i} 
                    rec={rec} 
                    onResend={onResend}
                    resending={resendingEmails}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ─── Stat badge ───────────────────────────────────────────────────────────────
const StatBadge = ({ icon: Icon, label, value, color }) => (
  <div className={`flex flex-col items-center justify-center p-3 rounded-lg border ${color} text-center`}>
    <Icon size={16} className="mb-1 opacity-70" />
    <p className="text-xs text-gray-500 font-medium">{label}</p>
    <p className="text-xl font-bold">{value}</p>
  </div>
);

const StatusPill = ({ status }) => {
  const meta = STATUS_META[status] || { label: status, color: 'text-gray-700 bg-gray-50 border-gray-200' };
  return (
    <span className={`px-2.5 py-0.5 text-xs font-bold rounded-full border ${meta.color}`}>
      {meta.label}
    </span>
  );
};

// ─── Single job card ──────────────────────────────────────────────────────────
const JobCard = ({ job, onResend, resendingEmails }) => {
  const [expanded, setExpanded] = useState(true);
  const progress = job.progressPercent || 0;
  const isProcessing = job.status === 'processing';

  return (
    <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 sm:px-5 py-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2 bg-blue-50 rounded-lg shrink-0">
              <BarChart3 size={18} className="text-blue-600" />
            </div>
            <div className="min-w-0 w-full">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm sm:text-base font-bold text-gray-900">Latest Bulk Upload</span>
                <StatusPill status={job.status} />
                {isProcessing && <Loader2 size={12} className="animate-spin text-blue-500" />}
              </div>
              <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2">
                <div className="flex items-start gap-2 px-2.5 py-2 rounded-md border border-blue-100 bg-blue-50 text-[11px] sm:text-xs font-medium text-blue-800">
                  <Clock size={13} className="text-blue-600 mt-0.5 shrink-0" />
                  <div className="leading-tight">
                    <p className="uppercase tracking-wide text-[10px] text-blue-700/80 font-semibold">Started</p>
                    <p className="text-blue-900 wrap-break-word">{fmtDate(job.startedAt || job.createdAt)}</p>
                  </div>
                </div>
                {job.completedAt && (
                  <div className="flex items-start gap-2 px-2.5 py-2 rounded-md border border-emerald-100 bg-emerald-50 text-[11px] sm:text-xs font-medium text-emerald-800">
                    <CheckCircle2 size={13} className="text-emerald-600 mt-0.5 shrink-0" />
                    <div className="leading-tight">
                      <p className="uppercase tracking-wide text-[10px] text-emerald-700/80 font-semibold">Completed</p>
                      <p className="text-emerald-900 wrap-break-word">{fmtDate(job.completedAt)}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="w-full sm:w-auto justify-center sm:justify-start shrink-0 flex items-center gap-1 px-2.5 sm:px-3 py-1.5 border border-gray-200 rounded-lg text-xs sm:text-sm text-gray-600 hover:bg-gray-50 transition-colors font-medium"
          >
            {expanded ? <><ChevronUp size={14} />Hide</> : <><ChevronDown size={14} />Details</>}
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-4">
          <StatBadge icon={CheckCircle2} label="Sent"    value={job.sentCount || 0}    color="text-emerald-700 bg-emerald-50 border-emerald-200" />
          <StatBadge icon={Clock}        label="Pending"  value={job.pendingCount || 0}  color="text-amber-700 bg-amber-50 border-amber-200" />
          <StatBadge icon={XCircle}      label="Failed"   value={job.failedCount || 0}   color="text-red-700 bg-red-50 border-red-200" />
        </div>

        {/* Progress bar */}
        <div className="mt-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-gray-500 mb-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2 py-0.5 rounded bg-gray-100 border border-gray-200 text-gray-600 font-medium">
                Total: {job.totalEmails || 0} agents
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded bg-gray-100 border border-gray-200 text-gray-600 font-medium">
                Interval: {job.intervalMinutes || 2} min
              </span>
            </div>
            <span className="font-bold">{progress}%</span>
          </div>
          <div className="w-full bg-gray-100 rounded-full h-1.5">
            <div
              className={`h-1.5 rounded-full transition-all duration-500 ${
                job.status === 'failed' ? 'bg-red-500'
                : job.status === 'completed_with_failures' ? 'bg-amber-500'
                : 'bg-blue-500'
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      {/* Expanded: agent lists with tabs */}
      {expanded && (
        <div className="border-t border-gray-100 px-4 sm:px-5 py-4 bg-gray-50/60">
          <JobDetailTabs 
            job={job} 
            onResend={onResend} 
            resendingEmails={resendingEmails} 
          />
        </div>
      )}
    </div>
  );
};

// ─── Main Page ────────────────────────────────────────────────────────────────
const AgentEmailStatus = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [resendingEmails, setResendingEmails] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });

  const fetchJobs = useCallback(async (page = 1, silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    setError('');
    try {
      const resp = await agentService.getAllBulkEmailJobs({ page, limit: 1 });
      setJobs(resp.data || []);
      setPagination({
        page: resp.pagination?.page || page,
        total: resp.pagination?.total || 0,
        totalPages: resp.pagination?.totalPages || 1,
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load email history');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const handleResend = async (email = null) => {
    if (jobs.length === 0) return;
    const jobId = jobs[0]._id;
    
    setResendingEmails(true);
    try {
      await agentService.resendFailedEmails(jobId, email ? { email } : {});
      toast.success(email ? `Initiated resend to ${email}` : 'Initiated resend to all failed agents');
      setTimeout(() => fetchJobs(1, true), 1000);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to initiate resending');
    } finally {
      setResendingEmails(false);
    }
  };

  useEffect(() => { fetchJobs(1); }, [fetchJobs]);

  useEffect(() => {
    const hasProcessing = jobs.some((j) => j.status === 'processing');
    if (!hasProcessing) return;
    const t = setInterval(() => fetchJobs(pagination.page, true), 5000);
    return () => clearInterval(t);
  }, [jobs, pagination.page, fetchJobs]);

  return (
    <div className="p-4 sm:p-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Agents', link: '/agents' },
          { label: 'Bulk Email Status' },
        ]}
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/agents')}
            className="w-fit flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-800 transition-colors"
          >
            <ArrowLeft size={16} />
            Back to Agents
          </button>
          <div className="hidden sm:block h-4 w-px bg-gray-300" />
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800 flex items-center gap-2">
            <Mail size={22} className="text-blue-600" />
            Bulk Email History
          </h1>
        </div>
        <button
          type="button"
          onClick={() => fetchJobs(pagination.page, true)}
          disabled={refreshing}
          className="w-full sm:w-auto justify-center sm:justify-start flex items-center gap-2 px-4 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50 transition-colors"
        >
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-4 text-sm">{error}</div>
      )}

      {loading && (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-500">
          <Loader2 size={32} className="animate-spin text-blue-500" />
          <p className="text-sm font-medium">Loading history...</p>
        </div>
      )}

      {!loading && !error && jobs.length === 0 && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 sm:p-12 text-center shadow-sm">
          <FileText size={48} className="mx-auto text-gray-300 mb-3" />
          <h3 className="text-lg font-semibold text-gray-700 mb-1">No History Found</h3>
          <p className="text-sm text-gray-500">No bulk email history. Previous history is cleared when you start a new bulk upload.</p>
          <button
            type="button"
            onClick={() => navigate('/agents')}
            className="mt-5 w-full sm:w-auto px-5 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 transition-colors"
          >
            Go to Agents
          </button>
        </div>
      )}

      {!loading && jobs.length > 0 && (
        <div className="space-y-4">
          {jobs.map((job) => (
            <JobCard 
              key={job._id} 
              job={job} 
              onResend={handleResend}
              resendingEmails={resendingEmails}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default AgentEmailStatus;
