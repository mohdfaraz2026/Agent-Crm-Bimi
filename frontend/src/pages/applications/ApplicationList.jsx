import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, CheckCircle, XCircle, Search, ChevronDown, ChevronUp } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import agentService from '../../services/agentService';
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
import { useToast } from '../../components/ui/toast';

const ApplicationList = () => {
  const navigate = useNavigate();
  const { success, error: showError } = useToast();
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmAction, setConfirmAction] = useState({ id: null, type: null, isOpen: false });
  const [expandedRows, setExpandedRows] = useState(new Set());

  useEffect(() => {
    fetchApplications();
  }, []);

  const fetchApplications = async () => {
    try {
      setLoading(true);
      const response = await agentService.getPendingAgents();
      // Backend returns { success, message, data: [...], pagination }
      const apps = response.data || [];
      setApplications(apps);
    } catch (error) {
      console.error('Error fetching applications:', error);
      showError("Failed to load applications");
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async () => {
    const { id, type } = confirmAction;
    if (!id || !type) return;

    try {
      if (type === 'approve') {
        await agentService.approveAgent(id);
        success("Agent approved successfully");
      } else if (type === 'reject') {
        await agentService.rejectAgent(id);
        success("Agent application rejected");
      }
      fetchApplications(); // Refresh list
    } catch {
      showError(`Failed to ${type} agent`);
    } finally {
      setConfirmAction({ id: null, type: null, isOpen: false });
    }
  };

  const openConfirm = (id, type) => {
    setConfirmAction({ id, type, isOpen: true });
  };

  const toggleRow = (rowId) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  };

  const filteredApplications = applications.filter(app =>
    (app.firstName + ' ' + app.lastName).toLowerCase().includes(searchTerm.toLowerCase()) ||
    app.companyName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    app.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const Badge = ({ children, color }) => (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-${color}-100 text-${color}-800`}>
      {children}
    </span>
  );

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading applications...</div>;
  }

  return (
    <div className="p-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Agents', link: '/agents' },
          { label: 'Agent Applications' }
        ]}
      />

      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Partner Applications</h1>
        <p className="text-gray-600 mt-1">Manage incoming partnership requests from agents</p>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
          <input
            type="text"
            placeholder="Search by name, company, or email..."
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        {filteredApplications.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-center w-10"></th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Applicant</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Company</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredApplications.map((app) => (
                  <React.Fragment key={app._id}>
                    <tr className={`hover:bg-gray-50 transition-colors ${expandedRows.has(app._id) ? 'bg-blue-50/20' : ''}`}>
                      <td className="px-4 py-4 text-center">
                        <button
                          type="button"
                          onClick={() => toggleRow(app._id)}
                          className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 hover:text-blue-600 transition-all cursor-pointer"
                          aria-label={expandedRows.has(app._id) ? 'Collapse row' : 'Expand row'}
                        >
                          {expandedRows.has(app._id) ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                        </button>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold">
                            {app.firstName?.[0] || 'A'}
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-gray-900">{app.firstName} {app.lastName}</div>
                            <div className="text-sm text-gray-500">{app.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{app.companyName}</div>
                        <div className="text-sm text-gray-500">{app.city}, {app.country}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <Badge color="yellow">Pending Review</Badge>
                      </td>
                    </tr>
                    {expandedRows.has(app._id) && (
                      <tr className="bg-slate-50/60 border-t border-slate-100">
                        <td colSpan="4" className="px-4 sm:px-6 py-5">
                          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Date Applied</p>
                                <p className="text-sm font-semibold text-gray-800">{new Date(app.createdAt).toLocaleDateString()}</p>
                              </div>
                              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Email</p>
                                <p className="text-sm font-semibold text-gray-800">{app.email || 'N/A'}</p>
                              </div>
                            </div>
                            <div className="mt-4 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-2">
                              <button
                                onClick={() => window.open(`/agents/view/${app._id}`, '_blank', 'noopener,noreferrer')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-blue-200 bg-white text-blue-700 hover:bg-blue-50 text-xs font-semibold transition-colors"
                                title="View Details"
                              >
                                <Eye className="w-4 h-4" />
                                View
                              </button>
                              <button
                                onClick={() => openConfirm(app._id, 'approve')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50 text-xs font-semibold transition-colors"
                                title="Approve"
                              >
                                <CheckCircle className="w-4 h-4" />
                                Approve
                              </button>
                              <button
                                onClick={() => openConfirm(app._id, 'reject')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-red-200 bg-white text-red-700 hover:bg-red-50 text-xs font-semibold transition-colors"
                                title="Reject"
                              >
                                <XCircle className="w-4 h-4" />
                                Reject
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-16 text-center bg-white">
            <div className="text-gray-300 text-6xl mb-6 flex justify-center">
              <CheckCircle size={64} />
            </div>
            <h3 className="text-2xl font-bold text-gray-800 mb-2">No Pending Applications</h3>
            <p className="text-gray-500 font-medium">
              You're all caught up! No new partner applications to review at this time.
            </p>
          </div>
        )}
      </div>

      {/* Confirmation Dialog */}
      <AlertDialog open={confirmAction.isOpen} onOpenChange={(isOpen) => setConfirmAction(prev => ({ ...prev, isOpen }))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Action</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction.type === 'approve'
                ? 'Are you sure you want to approve this agent? They will get an approval email.'
                : 'Are you sure you want to reject this application? This cannot be undone.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleAction}
              className={confirmAction.type === 'approve' ? "bg-green-600" : "bg-red-600"}
            >
              {confirmAction.type === 'approve' ? 'Yes, Approve' : 'Yes, Reject'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ApplicationList;
