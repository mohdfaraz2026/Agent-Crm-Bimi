import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UploadCloud, Mail, MailOpen, CheckCircle, XCircle, Clock,
  ChevronDown, ChevronRight, ChevronLeft, RefreshCw, FileText, Users, AlertTriangle, Eye, Download
} from 'lucide-react';
import { getFullUrl } from '../../utils/helpers';
import { jsPDF } from 'jspdf';
import agentService from '../../services/agentService';
import PageHeader from '../../components/layout/PageHeader';
import { useToast } from '../../components/ui/toast';

const BulkUploadHistory = () => {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedJobs, setExpandedJobs] = useState(new Set());
  const [activeTab, setActiveTab] = useState({}); // { jobId: 'sent'|'failed'|'pending'|'skipped' }
  const [pagination, setPagination] = useState({}); // { jobId: { currentPage: 1, pageSize: 25 } }
  const toast = useToast();
  const navigate = useNavigate();

  const fetchJobs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await agentService.getAllBulkEmailJobs({ limit: 5 });
      setJobs(res.data || []);
    } catch {
      toast.error('Failed to load import history');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const toggleExpand = (id) => {
    setExpandedJobs(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else {
        next.add(id);
        // Initialize pagination for this job if not exists
        if (!pagination[id]) {
          setPagination(curr => ({ ...curr, [id]: { currentPage: 1, pageSize: 25 } }));
        }
      }
      return next;
    });
  };

  const getJobPagination = (jobId) => {
    return pagination[jobId] || { currentPage: 1, pageSize: 25 };
  };

  const updatePagination = (jobId, updates) => {
    setPagination(prev => ({
      ...prev,
      [jobId]: { ...getJobPagination(jobId), ...updates }
    }));
  };

  const TablePagination = ({ totalItems, config, onUpdate }) => {
    const { currentPage, pageSize } = config;
    const isAll = pageSize === 'all';
    const effectivePageSize = isAll ? totalItems : pageSize;
    const totalPages = isAll ? 1 : Math.ceil(totalItems / effectivePageSize);

    if (totalItems === 0) return null;

    return (
      <div className="px-3 sm:px-4 py-3 bg-gray-50/50 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
          <div className="flex items-center gap-3">
            <span className="text-xs text-gray-500 font-medium whitespace-nowrap">Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                const val = e.target.value === 'all' ? 'all' : parseInt(e.target.value);
                onUpdate({ pageSize: val, currentPage: 1 });
              }}
              className="text-xs border border-gray-200 rounded px-2 py-1 bg-white font-bold text-gray-700 outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value="all">All</option>
            </select>
          </div>
          <span className="text-[10px] sm:text-xs text-gray-400 font-medium">
            Showing {isAll ? 1 : (currentPage - 1) * pageSize + 1}-{isAll ? totalItems : Math.min(currentPage * pageSize, totalItems)} of {totalItems}
          </span>
        </div>

        {!isAll && totalPages > 1 && (
          <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-gray-100 sm:border-transparent">
            <button
              disabled={currentPage === 1}
              onClick={() => onUpdate({ currentPage: currentPage - 1 })}
              className="p-1.5 rounded hover:bg-gray-100 disabled:opacity-30 transition-all text-gray-500"
            >
              <ChevronLeft size={16} />
            </button>
            
            <div className="flex items-center px-3 min-w-[100px] justify-center">
              <span className="text-xs font-bold text-gray-700">{currentPage}</span>
              <span className="text-xs text-gray-400 mx-1.5">/</span>
              <span className="text-xs font-bold text-gray-700">{totalPages}</span>
            </div>

            <button
              disabled={currentPage === totalPages}
              onClick={() => onUpdate({ currentPage: currentPage + 1 })}
              className="p-1.5 rounded hover:bg-gray-100 disabled:opacity-30 transition-all text-gray-500"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
    );
  };

  const getStatusStyle = (status) => {
    switch (status) {
      case 'completed': return 'bg-green-100 text-green-700';
      case 'completed_with_failures': return 'bg-amber-100 text-amber-700';
      case 'processing': return 'bg-blue-100 text-blue-700 animate-pulse';
      case 'failed': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-600';
    }
  };

  const getRecipientStatusStyle = (status) => {
    if (status === 'sent') return 'text-green-600';
    if (status === 'failed' || status === 'email_failed') return 'text-red-500';
    return 'text-gray-400';
  };

  const generatePDFReport = (job) => {
    const doc = new jsPDF();
    const recipients = job.recipients || [];
    const invalidRows = job.invalidRows || [];
    const openedCount = recipients.filter(r => r.isOpened).length;
    const sentCount = job.sentCount || 0;
    const failedCount = (job.failedCount || 0) + (job.emailFailedCount || 0);
    const total = job.totalEmails || 0;

    // Header
    doc.setFillColor(30, 58, 138);
    doc.rect(0, 0, 210, 40, 'F');
    doc.setFontSize(18);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text('BULK IMPORT EMAIL REPORT', 14, 20);
    
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(200, 210, 255);
    
    // Truncate import label if too long
    const rawLabel = job.importLabel || job._id;
    const cleanLabel = rawLabel.length > 60 ? rawLabel.substring(0, 57) + '...' : rawLabel;
    doc.text(`Import: ${cleanLabel}`, 14, 30);
    doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, 140, 30);

    // Summary cards
    const cardY = 50;
    const cardW = 32;
    const cardH = 20;
    const gutter = 4;

    const cards = [
      { label: 'TOTAL', value: total, fill: [243, 244, 246], text: [30, 58, 138] },
      { label: 'SENT', value: sentCount, fill: [236, 253, 245], text: [5, 150, 105] },
      { label: 'FAILED', value: failedCount, fill: [254, 242, 242], text: [220, 38, 38] },
      { label: 'OPENED', value: openedCount, fill: [245, 243, 255], text: [124, 58, 237] },
      { label: 'SKIPPED', value: job.skippedCount || 0, fill: [255, 251, 235], text: [180, 83, 9] },
    ];


    cards.forEach((card, i) => {
      doc.setFillColor(...card.fill);
      doc.roundedRect(14 + i * (cardW + gutter), cardY, cardW, cardH, 2, 2, 'F');
      doc.setFontSize(7);
      doc.setTextColor(...card.text);
      doc.setFont('helvetica', 'bold');
      doc.text(card.label, 14 + i * (cardW + gutter) + 3, cardY + 7);
      doc.setFontSize(12);
      doc.text(String(card.value), 14 + i * (cardW + gutter) + 3, cardY + 15);
    });

    // Table Section
    let y = cardY + cardH + 16;
    doc.setDrawColor(229, 231, 235);
    doc.line(14, y - 4, 196, y - 4);
    doc.setFontSize(11);
    doc.setTextColor(31, 41, 55);
    doc.setFont('helvetica', 'bold');
    doc.text('1. Delivery & Open Status (Recipients)', 14, y);
    y += 8;

    // Table head helper
    const drawTableHeader = (currentY, headers) => {
      doc.setFillColor(249, 250, 251);
      doc.rect(14, currentY - 5, 182, 8, 'F');
      doc.setFontSize(7.5);
      doc.setTextColor(107, 114, 128);
      doc.setFont('helvetica', 'bold');
      headers.forEach(h => doc.text(h.label, h.x, currentY));
      return currentY + 8;
    };

    const recipientHeaders = [
      { label: 'S.N.', x: 16 },
      { label: 'NAME', x: 28 },
      { label: 'CONTACT', x: 60 },
      { label: 'IMPORT TIME', x: 110 },
      { label: 'DELIVERY', x: 145 },
      { label: 'OPEN STATUS', x: 175 }
    ];

    y = drawTableHeader(y, recipientHeaders);

    recipients.forEach((r, idx) => {
      if (y > 275) {
        doc.addPage();
        y = 20;
        y = drawTableHeader(y, recipientHeaders);
      }

      const deliveryStatus = r.status === 'sent' ? 'SENT'
        : r.status === 'email_failed' ? 'EMAIL FAIL'
        : r.status === 'failed' ? 'FAILED'
        : 'PENDING';

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(107, 114, 128);
      doc.text(String(idx + 1), 16, y);

      doc.setTextColor(31, 41, 55);
      doc.setFont('helvetica', 'bold');
      const nameStr = (r.name || 'N/A').length > 18 ? (r.name).substring(0, 15) + '...' : (r.name || 'N/A');
      doc.text(nameStr, 28, y);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(75, 85, 99);
      const emailStr = (r.email || '').length > 25 ? (r.email).substring(0, 22) + '...' : (r.email || '');
      doc.text(emailStr, 60, y);
      if (r.phone) {
        doc.setFontSize(6);
        doc.text(r.phone, 60, y + 3.5);
      }

      // Import Time column
      doc.setFontSize(7.5);
      doc.setTextColor(107, 114, 128);
      const rowImportTime = new Date(job.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' });
      doc.text(rowImportTime, 110, y);

      // Delivery column
      doc.setFontSize(7.5);
      if (deliveryStatus === 'SENT') doc.setTextColor(5, 150, 105);
      else if (deliveryStatus.includes('FAIL')) doc.setTextColor(220, 38, 38);
      else doc.setTextColor(150);
      doc.setFont('helvetica', 'bold');
      doc.text(deliveryStatus, 145, y);

      // Open status column
      if (r.isOpened) {
        doc.setTextColor(124, 58, 237);
        doc.setFont('helvetica', 'bold');
        doc.text('OPENED', 175, y);
        if (r.openedAt) {
          doc.setFontSize(6);
          doc.setFont('helvetica', 'normal');
          doc.text(new Date(r.openedAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }), 175, y + 3.5);
        }
      } else {
        doc.setTextColor(200);
        doc.setFont('helvetica', 'normal');
        doc.text(r.status === 'sent' ? 'NOT OPENED' : '—', 175, y);
      }

      doc.setDrawColor(243, 244, 246);
      doc.line(14, y + 4, 196, y + 4);
      y += 11;
    });

    // Skipped Records Section
    if (invalidRows.length > 0) {
      if (y > 250) {
        doc.addPage();
        y = 20;
      } else {
        y += 10;
      }

      doc.setFontSize(11);
      doc.setTextColor(31, 41, 55);
      doc.setFont('helvetica', 'bold');
      doc.text('2. Skipped Records (Validation Errors)', 14, y);
      y += 8;

      const skipHeaders = [
        { label: 'ROW', x: 16 },
        { label: 'CONTACT', x: 30 },
        { label: 'IMPORT TIME', x: 80 },
        { label: 'REASON FOR SKIPPING', x: 125 }
      ];

      y = drawTableHeader(y, skipHeaders);

      invalidRows.forEach((ir) => {
        if (y > 275) {
          doc.addPage();
          y = 20;
          y = drawTableHeader(y, skipHeaders);
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(107, 114, 128);
        doc.text(String(ir.row), 16, y);

        doc.setTextColor(31, 41, 55);
        const contactStr = (ir.email || '').length > 25 ? (ir.email).substring(0, 22) + '...' : (ir.email || '—');
        doc.text(contactStr, 30, y);
        if (ir.phone) {
          doc.setFontSize(6);
          doc.text(ir.phone, 30, y + 3.5);
        }

        doc.setFontSize(7.5);
        const skipTime = new Date(job.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' });
        doc.text(skipTime, 80, y);

        doc.setTextColor(180, 83, 9);
        const reasonStr = (ir.reason || '').length > 55 ? (ir.reason).substring(0, 52) + '...' : (ir.reason || '');
        doc.text(reasonStr, 125, y);

        doc.setDrawColor(243, 244, 246);
        doc.line(14, y + 4, 196, y + 4);
        y += 11;
      });
    }

    // Footer
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.setTextColor(180);
      doc.text(`Page ${i} of ${pageCount} | BIMI Partner CRM Bulk Import Report`, 105, 290, { align: 'center' });
    }

    try {
      const blobUrl = doc.output('bloburl');
      window.open(blobUrl, '_blank');
    } catch {
      doc.save(`BulkImport_Report_${new Date().getTime()}.pdf`);
    }
  };


  return (
    <div className="p-4 sm:p-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Agents', link: '/agents' },
          { label: 'Import History' }
        ]}
        backPath="/agents"
      />

      <div className="mb-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800 truncate">Bulk Import History</h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">Last 5 imports — email delivery & open tracking</p>
        </div>
        <div className="flex flex-wrap gap-2 sm:gap-3">
          <button
            onClick={fetchJobs}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 sm:px-4 py-2 border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-50 text-xs sm:text-sm font-medium transition-colors"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            onClick={() => navigate('/agents', { state: { openBulkModal: true } })}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 text-xs sm:text-sm font-medium transition-colors"
          >
            <UploadCloud size={14} />
            New Import
          </button>
        </div>
      </div>

      {loading && jobs.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-16 text-center text-gray-500">
          <RefreshCw size={28} className="animate-spin mx-auto mb-3 text-gray-400" />
          <p>Loading import history...</p>
        </div>
      ) : jobs.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 sm:p-16 text-center">
          <UploadCloud size={40} className="mx-auto mb-3 text-gray-300" />
          <p className="text-gray-500 font-medium">No imports yet</p>
          <p className="text-sm text-gray-400 mt-1">Use "Bulk Add Agents" on the Agents page to get started.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {jobs.map((job, jobIdx) => {
            const isExpanded = expandedJobs.has(job._id);
            const recipients = job.recipients || [];
            const openedCount = recipients.filter(r => r.isOpened).length;
            const sentCount = job.sentCount || 0;
            const failedCount = (job.failedCount || 0) + (job.emailFailedCount || 0);
            const pendingCount = job.pendingCount || 0;
            const openRate = sentCount > 0 ? Math.round((openedCount / sentCount) * 100) : 0;
            const processed = sentCount + failedCount;
            const total = job.totalEmails || 0;
            const progressPct = total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : 0;

            return (
              <div key={job._id} className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
                {/* Job Header */}
                <div
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-4 sm:p-5 cursor-pointer hover:bg-gray-50 transition-colors gap-3"
                  onClick={() => toggleExpand(job._id)}
                >
                  <div className="flex items-start gap-2 sm:gap-3 min-w-0">
                    <div className="mt-1">
                      {isExpanded
                        ? <ChevronDown size={18} className="text-gray-400 shrink-0" />
                        : <ChevronRight size={18} className="text-gray-400 shrink-0" />
                      }
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="font-bold text-gray-900 text-sm sm:text-base truncate max-w-[150px] sm:max-w-none">
                          {job.importLabel || `Import #${jobs.length - jobIdx}`}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-bold uppercase ${getStatusStyle(job.status)}`}>
                          {job.status?.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-gray-500 bg-gray-50 px-1.5 py-0.5 rounded border border-gray-100">
                          <Users size={11} className="text-gray-400" />
                          <span className="font-semibold text-gray-700">{total}</span> agents
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-green-600 bg-green-50 px-1.5 py-0.5 rounded border border-green-100">
                          <CheckCircle size={11} />
                          <span className="font-semibold">{sentCount}</span> sent
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-100">
                          <MailOpen size={11} />
                          <span className="font-semibold">{openedCount}</span> ({openRate}%)
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mt-2 sm:mt-0 shrink-0" onClick={e => e.stopPropagation()}>
                    <span className="text-[10px] sm:text-xs text-gray-400 font-medium order-last sm:order-first w-full sm:w-auto text-right sm:text-left mt-1 sm:mt-0">
                      {new Date(job.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </span>
                    <button
                      onClick={() => generatePDFReport(job)}
                      className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-100 text-indigo-700 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      <FileText size={13} />
                      <span className="sm:inline">Report</span>
                    </button>
                    {job.backupFilePath && (
                      <a
                        href={getFullUrl(job.backupFilePath)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 border border-blue-100 text-blue-700 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                        onClick={e => e.stopPropagation()}
                      >
                        <Download size={13} />
                        <span className="whitespace-nowrap">Template</span>
                      </a>
                    )}
                  </div>
                </div>

                <div className="px-4 sm:px-5 pb-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
                  <div className="bg-gray-50 border border-gray-100 rounded-lg p-2 flex flex-col items-center justify-center">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-tight mb-1">Total</span>
                    <span className="text-base sm:text-lg font-black text-gray-800">{total}</span>
                  </div>
                  <div className="bg-green-50/50 border border-green-100 rounded-lg p-2 flex flex-col items-center justify-center">
                    <span className="text-[10px] font-bold text-green-500 uppercase tracking-tight mb-1">Sent</span>
                    <span className="text-base sm:text-lg font-black text-green-700">{sentCount}</span>
                  </div>
                  <div className="bg-red-50/50 border border-red-100 rounded-lg p-2 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-bold text-red-400 uppercase tracking-tight mb-1">Failed</span>
                    <span className="text-base sm:text-lg font-black text-red-600">{failedCount}</span>
                  </div>
                  <div className="bg-amber-50/50 border border-amber-100 rounded-lg p-2 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-bold text-amber-400 uppercase tracking-tight mb-1">Pending</span>
                    <span className="text-base sm:text-lg font-black text-amber-600">{pendingCount}</span>
                  </div>
                  <div className="bg-orange-50/50 border border-orange-100 rounded-lg p-2 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-bold text-orange-400 uppercase tracking-tight mb-1">Skipped</span>
                    <span className="text-base sm:text-lg font-black text-orange-600">{job.skippedCount || 0}</span>
                  </div>
                  <div className="bg-purple-50/50 border border-purple-100 rounded-lg p-2 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-bold text-purple-500 uppercase tracking-tight mb-1">Opened</span>
                    <span className="text-base sm:text-lg font-black text-purple-700">{openedCount}</span>
                  </div>
                </div>


                {/* Progress Bar */}
                <div className="px-4 sm:px-5 pb-4">
                  <div className="flex justify-between text-xs text-gray-500 mb-1">
                    <span>Email Progress</span>
                    <span>{progressPct}%</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-1.5">
                    <div
                      className="bg-blue-500 h-1.5 rounded-full transition-all duration-500"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>


                {/* Expanded recipient list */}
                {isExpanded && (
                  <div className="border-t border-gray-200">
                    {/* Premium Tabs Selection - Scrollable on mobile */}
                    <div className="flex border-b border-gray-200 bg-gray-50/50 overflow-x-auto scrollbar-hide no-scrollbar">
                      <div className="flex px-2 sm:px-4">
                        {[
                          { id: 'sent', label: 'Sent', count: sentCount, icon: CheckCircle, activeColor: 'border-green-600 text-green-700 bg-green-50/50', iconColor: 'text-green-600', bubbleColor: 'bg-green-100 text-green-700' },
                          { id: 'failed', label: 'Failed', count: failedCount, icon: XCircle, activeColor: 'border-red-600 text-red-700 bg-red-50/50', iconColor: 'text-red-500', bubbleColor: 'bg-red-100 text-red-700' },
                          { id: 'pending', label: 'Pending', count: pendingCount, icon: Clock, activeColor: 'border-amber-600 text-amber-700 bg-amber-50/50', iconColor: 'text-amber-500', bubbleColor: 'bg-amber-100 text-amber-700' },
                          { id: 'skipped', label: 'Skipped', count: job.skippedCount || 0, icon: AlertTriangle, activeColor: 'border-orange-600 text-orange-700 bg-orange-50/50', iconColor: 'text-orange-500', bubbleColor: 'bg-orange-100 text-orange-700' }
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            onClick={() => {
                              setActiveTab(prev => ({ ...prev, [job._id]: tab.id }));
                              updatePagination(job._id, { currentPage: 1 });
                            }}
                            className={`flex items-center gap-2.5 px-4 py-3.5 text-xs sm:text-sm font-bold border-b-2 transition-all duration-200 whitespace-nowrap hover:bg-gray-100/80 ${
                              (activeTab[job._id] || 'sent') === tab.id
                                ? `${tab.activeColor} translate-y-0`
                                : 'border-transparent text-gray-500 hover:text-gray-700'
                            }`}
                          >
                            <tab.icon size={16} className={tab.iconColor} />
                            <span className="uppercase tracking-wide">{tab.label}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-black shadow-sm ${
                              (activeTab[job._id] || 'sent') === tab.id ? tab.bubbleColor : 'bg-gray-200 text-gray-500'
                            }`}>
                              {tab.count}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="min-w-full">
                      {(activeTab[job._id] || 'sent') === 'skipped' ? (
                        <>
                          {/* Skipped Rows - Desktop Table */}
                          <div className="hidden md:block">
                            <table className="w-full text-sm">
                              <thead className="bg-gray-50 border-b border-gray-200">
                                <tr>
                                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase w-20">Row #</th>
                                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Contact</th>
                                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Import Time</th>
                                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Reason for Skip</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100">
                                {(!job.invalidRows || job.invalidRows.length === 0) ? (
                                  <tr>
                                    <td colSpan={4} className="px-4 py-8 text-center text-gray-400 text-sm italic">No records skipped in this import</td>
                                  </tr>
                                ) : job.invalidRows
                                    .slice(
                                      getJobPagination(job._id).pageSize === 'all' ? 0 : (getJobPagination(job._id).currentPage - 1) * getJobPagination(job._id).pageSize,
                                      getJobPagination(job._id).pageSize === 'all' ? job.invalidRows.length : getJobPagination(job._id).currentPage * getJobPagination(job._id).pageSize
                                    )
                                    .map((ir, i) => (
                                  <tr key={i} className="hover:bg-amber-50/30 transition-colors">
                                    <td className="px-4 py-3 text-gray-900 font-bold text-xs">Row {ir.row}</td>
                                    <td className="px-4 py-3">
                                      <div className="text-gray-900 text-sm">{ir.email || '—'}</div>
                                      {ir.phone && <div className="text-gray-400 text-xs">{ir.phone}</div>}
                                    </td>
                                    <td className="px-4 py-3 text-xs text-gray-500">
                                      {new Date(job.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                                    </td>
                                    <td className="px-4 py-3">
                                      <span className="inline-flex items-center gap-1.5 text-amber-700 bg-amber-50 px-2 py-1 rounded-md text-xs font-medium border border-amber-100">
                                        <AlertTriangle size={12} />
                                        {ir.reason}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {/* Skipped Rows - Mobile Cards */}
                          <div className="md:hidden divide-y divide-gray-100">
                            {(!job.invalidRows || job.invalidRows.length === 0) ? (
                              <div className="px-4 py-8 text-center text-gray-400 text-sm italic">No records skipped</div>
                            ) : job.invalidRows
                                .slice(
                                  getJobPagination(job._id).pageSize === 'all' ? 0 : (getJobPagination(job._id).currentPage - 1) * getJobPagination(job._id).pageSize,
                                  getJobPagination(job._id).pageSize === 'all' ? job.invalidRows.length : getJobPagination(job._id).currentPage * getJobPagination(job._id).pageSize
                                )
                                .map((ir, i) => (
                              <div key={i} className="p-4 bg-white space-y-3">
                                <div className="flex justify-between items-start">
                                  <span className="text-xs font-black text-gray-400 uppercase tracking-tighter">Row #{ir.row}</span>
                                  <span className="text-[10px] text-gray-400">{new Date(job.createdAt).toLocaleDateString('en-IN', { dateStyle: 'short' })}</span>
                                </div>
                                <div>
                                  <div className="text-sm font-bold text-gray-900">{ir.email || '—'}</div>
                                  {ir.phone && <div className="text-xs text-gray-500">{ir.phone}</div>}
                                </div>
                                <div className="pt-1">
                                  <div className="flex items-start gap-2 text-amber-700 bg-amber-50/50 p-2 rounded-lg border border-amber-100 text-[11px] font-semibold">
                                    <AlertTriangle size={14} className="shrink-0" />
                                    <span>{ir.reason}</span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>

                          <TablePagination
                            totalItems={job.invalidRows?.length || 0}
                            config={getJobPagination(job._id)}
                            onUpdate={(updates) => updatePagination(job._id, updates)}
                          />
                        </>) : (
                        <>
                          {/* Recipients - Desktop Table */}
                          <div className="hidden md:block">
                            <table className="w-full text-sm">
                              <thead className="bg-gray-50 border-b border-gray-200">
                                <tr>
                                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase w-8">#</th>
                                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Name</th>
                                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Contact</th>
                                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Import Time</th>
                                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Delivery</th>
                                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Open Status</th>
                                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Opened At</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100">
                                {(() => {
                                  const filteredRecipients = recipients.filter(r => {
                                    const tab = activeTab[job._id] || 'sent';
                                    if (tab === 'sent') return r.status === 'sent';
                                    if (tab === 'failed') return r.status === 'failed' || r.status === 'email_failed';
                                    if (tab === 'pending') return r.status === 'pending';
                                    return true;
                                  });

                                  if (filteredRecipients.length === 0) {
                                    return (
                                      <tr>
                                        <td colSpan={7} className="px-4 py-8 text-center text-gray-400 text-sm italic">
                                          No {(activeTab[job._id] || 'sent')} records found
                                        </td>
                                      </tr>
                                    );
                                  }

                                  const { currentPage, pageSize } = getJobPagination(job._id);
                                  const paginatedRecipients = pageSize === 'all' 
                                    ? filteredRecipients 
                                    : filteredRecipients.slice((currentPage - 1) * pageSize, currentPage * pageSize);

                                  return paginatedRecipients.map((r, rIdx) => (
                                    <tr key={rIdx} className="hover:bg-gray-50 transition-colors">
                                      <td className="px-4 py-3 text-gray-400 text-xs">{(pageSize === 'all' ? 0 : (currentPage - 1) * pageSize) + rIdx + 1}</td>
                                      <td className="px-4 py-3">
                                        <span className="font-medium text-gray-900 text-sm">{r.name || '—'}</span>
                                      </td>
                                      <td className="px-4 py-3">
                                        <div className="text-gray-900 text-sm break-all">{r.email}</div>
                                        {r.phone && <div className="text-gray-400 text-xs">{r.phone}</div>}
                                      </td>
                                      <td className="px-4 py-3 text-xs text-gray-500">
                                        {new Date(job.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                                      </td>
                                      <td className="px-4 py-3">
                                        <span className={`text-xs font-bold uppercase ${getRecipientStatusStyle(r.status)}`}>
                                          {r.status === 'sent' ? '✓ Sent'
                                            : r.status === 'email_failed' ? '✗ Email Failed'
                                            : r.status === 'failed' ? '✗ Failed'
                                            : '⏳ Pending'}
                                        </span>
                                        {r.errorMessage && (activeTab[job._id] === 'failed') && (
                                          <div className="text-[10px] text-red-400 mt-0.5 leading-tight max-w-[160px] whitespace-normal" title={r.errorMessage}>
                                            Error: {r.errorMessage}
                                          </div>
                                        )}
                                      </td>
                                      <td className="px-4 py-3">
                                        {r.isOpened ? (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-50 border border-purple-100 text-purple-700 rounded-full text-[10px] font-bold">
                                            <MailOpen size={11} />
                                            Opened
                                          </span>
                                        ) : r.status === 'sent' ? (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-50 border border-gray-200 text-gray-400 rounded-full text-[10px]">
                                            <Mail size={11} />
                                            Not Opened
                                          </span>
                                        ) : (
                                          <span className="text-gray-300 text-xs">—</span>
                                        )}
                                      </td>
                                      <td className="px-4 py-3 text-xs text-gray-500">
                                        {r.openedAt
                                          ? new Date(r.openedAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })
                                          : '—'
                                        }
                                      </td>
                                    </tr>
                                  ));
                                })()}
                              </tbody>
                            </table>
                          </div>

                          {/* Recipients - Mobile Cards */}
                          <div className="md:hidden divide-y divide-gray-100">
                            {(() => {
                              const filteredRecipients = recipients.filter(r => {
                                const tab = activeTab[job._id] || 'sent';
                                if (tab === 'sent') return r.status === 'sent';
                                if (tab === 'failed') return r.status === 'failed' || r.status === 'email_failed';
                                if (tab === 'pending') return r.status === 'pending';
                                return true;
                              });

                              if (filteredRecipients.length === 0) {
                                return (
                                  <div className="px-4 py-8 text-center text-gray-400 text-sm italic">
                                    No {(activeTab[job._id] || 'sent')} records found
                                  </div>
                                );
                              }

                              const { currentPage, pageSize } = getJobPagination(job._id);
                              const paginatedRecipients = pageSize === 'all' 
                                ? filteredRecipients 
                                : filteredRecipients.slice((currentPage - 1) * pageSize, currentPage * pageSize);

                              return paginatedRecipients.map((r, rIdx) => (
                                <div key={rIdx} className="p-4 bg-white space-y-3">
                                  <div className="flex justify-between items-center">
                                    <span className="text-xs font-black text-gray-400 uppercase tracking-tighter">
                                      #{(pageSize === 'all' ? 0 : (currentPage - 1) * pageSize) + rIdx + 1}
                                    </span>
                                    <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                                      r.status === 'sent' ? 'bg-green-100 text-green-700' : 
                                      r.status.includes('failed') ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                                    }`}>
                                      {r.status.replace('_', ' ')}
                                    </span>
                                  </div>
                                  
                                  <div className="space-y-1">
                                    <div className="text-sm font-bold text-gray-900">{r.name || '—'}</div>
                                    <div className="text-[11px] text-gray-500 break-all">{r.email}</div>
                                    {r.phone && <div className="text-[11px] text-gray-400">{r.phone}</div>}
                                  </div>

                                  <div className="flex items-center justify-between pt-1 border-t border-gray-50">
                                    <div className="flex items-center gap-1.5">
                                      {r.isOpened ? (
                                        <span className="flex items-center gap-1 text-[11px] font-bold text-purple-600">
                                          <MailOpen size={12} />
                                          Opened
                                        </span>
                                      ) : (
                                        <span className="flex items-center gap-1 text-[11px] text-gray-400">
                                          <Mail size={12} />
                                          Unopened
                                        </span>
                                      )}
                                    </div>
                                    {r.openedAt && (
                                      <span className="text-[10px] text-gray-400">
                                        {new Date(r.openedAt).toLocaleDateString()}
                                      </span>
                                    )}
                                  </div>
                                  
                                  {r.errorMessage && (activeTab[job._id] === 'failed') && (
                                    <div className="mt-2 text-[10px] text-red-500 bg-red-50 p-2 rounded border border-red-100 italic">
                                      Error: {r.errorMessage}
                                    </div>
                                  )}
                                </div>
                              ));
                            })()}
                          </div>

                          <TablePagination
                            totalItems={recipients.filter(r => {
                              const tab = activeTab[job._id] || 'sent';
                              if (tab === 'sent') return r.status === 'sent';
                              if (tab === 'failed') return r.status === 'failed' || r.status === 'email_failed';
                              if (tab === 'pending') return r.status === 'pending';
                              return true;
                            }).length}
                            config={getJobPagination(job._id)}
                            onUpdate={(updates) => updatePagination(job._id, updates)}
                          />
                        </>)}
                    </div>
                  </div>
                )}

              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default BulkUploadHistory;
