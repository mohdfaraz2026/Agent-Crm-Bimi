import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FiSearch, FiCheck, FiArrowLeft, FiClock, FiMail, FiFileText, FiEdit2 } from 'react-icons/fi';
import { Filter, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';
import PageHeader from '../../../components/layout/PageHeader';
import { documentService } from '../../../services/documentService';
import agentService from '../../../services/agentService';
import { agentSourceService } from '../../../services/agentSourceService';
import apiClient from '../../../services/apiClient';
import { useToast } from '../../../components/ui/toast';

const cleanNamePart = (value) => {
  const normalized = String(value || '').trim();
  return normalized.toLowerCase() === 'n/a' ? '' : normalized;
};

const getAgentDisplayName = (agent) => {
  if (!agent) return 'Agent';
  const fullName = cleanNamePart(agent.fullName);
  if (fullName) {
    return fullName
      .replace(/\s+N\/A$/i, '')
      .replace(/^N\/A\s+/i, '')
      .trim();
  }

  const firstName = cleanNamePart(agent.firstName);
  const lastName = cleanNamePart(agent.lastName);
  return `${firstName} ${lastName}`.trim() || 'Agent';
};

const IssueAuthorizationPage = () => {
  const [agents, setAgents] = useState([]);
  const [issuedAgentIds, setIssuedAgentIds] = useState(new Set());
  
  // Filter state
  const [filterInputs, setFilterInputs] = useState({
    source: '',
    search: '',
    status: 'all',
    country: '',
    state: '',
    city: '',
    activityStatus: ''
  });
  const [appliedFilters, setAppliedFilters] = useState({
    source: '',
    search: '',
    status: 'all',
    country: '',
    state: '',
    city: '',
    activityStatus: ''
  });
  
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

  const [agentSources, setAgentSources] = useState([]);
  const [locations, setLocations] = useState({ countries: [], states: [], cities: [] });

  const [selectedAgent, setSelectedAgent] = useState(null);
  const [template, setTemplate] = useState(null);
  const [loading, setLoading] = useState(false);
  const [fetchingData, setFetchingData] = useState(true);
  const [editMode, setEditMode] = useState(false);
  const [currentStep, setCurrentStep] = useState(1); // 1: Select Agent, 2: Issuance Details

  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    refNoValue: "",
    issueDocument: true,
    sendInMail: false
  });

  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const editId = queryParams.get('edit');

  useEffect(() => {
    fetchInitialData();
  }, [editId]);

  useEffect(() => {
    fetchAgents(1);
  }, [appliedFilters]);

  useEffect(() => {
    const fetchLocations = async () => {
      try {
        const res = await agentService.getUniqueLocations({
          source: filterInputs.source,
          status: filterInputs.status === 'all' ? '' : filterInputs.status,
          country: filterInputs.country,
          state: filterInputs.state,
        });
        if (res?.success) {
          setLocations(res.data);
        }
      } catch (err) {
        console.error('Failed to fetch agent locations', err);
      }
    };
    fetchLocations();
  }, [filterInputs.source, filterInputs.status, filterInputs.country, filterInputs.state]);

  const fetchInitialData = async () => {
    try {
      setFetchingData(true);
      setEditMode(!!editId);

      // Fetch Sources
      const sourceRes = await agentSourceService.getAllAgentSources();
      if (sourceRes?.success) setAgentSources(sourceRes.data || []);

      // Fetch Issued Documents to know who already has letters
      const docsRes = await documentService.getIssuedDocuments();
      let editingLetter = null;
      const ids = new Set();
      if (docsRes.success) {
        docsRes.data.forEach(doc => {
          const docAgentId = doc.agentId?._id || doc.agentId;
          if (doc.status === 'issued') ids.add(String(docAgentId));
          if (editId && doc._id === editId) editingLetter = doc;
        });
        setIssuedAgentIds(ids);
      }

      // Fetch "Authorization Letter" Template
      const templatesRes = await apiClient.get('/document-templates');
      let foundTemplate = null;
      if (templatesRes.data.success) {
        foundTemplate = templatesRes.data.data.find(t =>
          t.templateName.toLowerCase().includes('authorization letter')
        );
        if (foundTemplate) {
          setTemplate(foundTemplate);
        }
      }

      // Handle direct edit mode
      if (editingLetter) {
        const targetId = String(editingLetter.agentId?._id || editingLetter.agentId);
        const agentRes = await agentService.getAgentById(targetId);
        if (agentRes?.success && agentRes.data?.agent) {
          setSelectedAgent(agentRes.data.agent);
          setFormData(prev => ({
            ...prev,
            date: new Date(editingLetter.date).toISOString().split('T')[0],
            refNoValue: editingLetter.refNoValue || "",
            sendInMail: editingLetter.mailStatus !== 'n/a'
          }));
          setCurrentStep(2); // Jump to step 2
        }
      } else if (foundTemplate && !editId) {
        // If not editing, fetch the next reference number based on the template
        fetchNextRefNo(foundTemplate._id);
      }
    } catch {
      toast.error('Failed to load initial data');
    } finally {
      setFetchingData(false);
    }
  };

  const fetchNextRefNo = async (templateId) => {
    try {
      const res = await apiClient.get(`/authorization-letters/next-ref-no?templateId=${templateId}`);
      if (res.data.success && res.data.nextRef) {
        setFormData(prev => ({ ...prev, refNoValue: res.data.nextRef }));
      }
    } catch (err) {
      console.error('Failed to fetch next reference number', err);
    }
  };

  const fetchAgents = async (page = 1) => {
    try {
      setFetchingData(true);
      const params = {
        page,
        limit: pagination.limit,
        source: appliedFilters.source,
        search: appliedFilters.search,
        country: appliedFilters.country,
        state: appliedFilters.state,
        city: appliedFilters.city,
        status: appliedFilters.status === 'all' ? '' : appliedFilters.status,
        activityStatus: appliedFilters.activityStatus,
        excludeIssuedAuthLetters: true,
      };
      
      const data = await agentService.getAgents(params);
      setAgents(data.data || []);
      setPagination({
        ...pagination,
        page: data.pagination?.page || page,
        total: data.pagination?.total || 0,
        totalPages: data.pagination?.totalPages || 0,
      });
    } catch (err) {
      console.error(err);
      toast.error('Failed to fetch agents');
    } finally {
      setFetchingData(false);
    }
  };

  const handleApplyFilter = () => {
    setAppliedFilters({ ...filterInputs });
  };

  const handleResetFilter = () => {
    const emptyFilters = { source: '', search: '', status: 'all', country: '', state: '', city: '', activityStatus: '' };
    setFilterInputs(emptyFilters);
    setAppliedFilters(emptyFilters);
  };

  const handleSelectAgent = (agent) => {
    if (issuedAgentIds.has(agent._id) && !editMode) {
        return;
    }
    setSelectedAgent(agent);
    setCurrentStep(2);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedAgent || !template) return;

    try {
      setLoading(true);
      const res = await documentService.issueDocument({
        ...formData,
        id: editId, 
        agentId: selectedAgent._id,
        templateId: template._id
      });

      if (res.success) {
        toast.success("Authorization Letter generated successfully!");
        navigate('/documents/authorization-letter');
      }
    } catch (error) {
      toast.error(error.message || "Failed to process document");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 w-full">
      <PageHeader 
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Authorization Letters', link: '/documents/authorization-letter' },
          { label: editMode ? 'Modify' : 'Issue New' }
        ]}
        backPath="/documents/authorization-letter"
      />

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">
          {editMode ? "Modify Authorization" : "Issue New Authorization"}
        </h1>
        <p className="text-gray-500 text-sm mt-1">
          {currentStep === 1 
            ? "Step 1: Search and select an approved agent." 
            : "Step 2: Provide issuance details for the selected agent."}
        </p>
      </div>

      {currentStep === 1 && (
        <div className="space-y-6">
          {/* Advanced Filter Bar */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="flex items-center gap-2 mb-4">
              <Filter size={16} className="text-gray-500" />
              <h2 className="text-sm font-semibold text-gray-800">Filters</h2>
            </div>
            
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6 mb-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Source</label>
                <select
                  value={filterInputs.source}
                  onChange={(e) => setFilterInputs({ ...filterInputs, source: e.target.value, country: '', state: '', city: '' })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                >
                  <option value="">All Sources</option>
                  {agentSources.map((source) => (
                    <option key={source._id} value={source._id}>{source.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select
                  value={filterInputs.status}
                  onChange={(e) => setFilterInputs({ ...filterInputs, status: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                >
                  <option value="all">All Status</option>
                  <option value="approved">Approved</option>
                  <option value="pending">Pending</option>
                  <option value="declined">Declined</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Country</label>
                <select
                  value={filterInputs.country}
                  onChange={(e) => setFilterInputs({ ...filterInputs, country: e.target.value, state: '', city: '' })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                >
                  <option value="">All Countries</option>
                  {locations.countries.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
                <select
                  value={filterInputs.state}
                  onChange={(e) => setFilterInputs({ ...filterInputs, state: e.target.value, city: '' })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                >
                  <option value="">All States</option>
                  {locations.states.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
                <select
                  value={filterInputs.city}
                  onChange={(e) => setFilterInputs({ ...filterInputs, city: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                >
                  <option value="">All Cities</option>
                  {locations.cities.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Activity Status</label>
                <select
                  value={filterInputs.activityStatus}
                  onChange={(e) => setFilterInputs({ ...filterInputs, activityStatus: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                >
                  <option value="">All Activity Status</option>
                  <option value="Active">Active (5+ Apps)</option>
                  <option value="Moderate">Moderate (2-4 Apps)</option>
                  <option value="Inactive">Inactive (0-1 Apps)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
              <div className="relative">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <input
                  type="text"
                  placeholder="Name, email, company or unique ID"
                  value={filterInputs.search}
                  onChange={(e) => setFilterInputs({ ...filterInputs, search: e.target.value })}
                  className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  onKeyDown={(e) => e.key === 'Enter' && handleApplyFilter()}
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-end gap-2">
              <button
                onClick={handleResetFilter}
                className="flex items-center justify-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors w-full sm:w-auto"
              >
                <RefreshCw size={14} />
                Reset
              </button>
              <button
                onClick={handleApplyFilter}
                className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors w-full sm:w-auto"
              >
                <FiCheck size={14} />
                Apply
              </button>
            </div>
          </div>

          {/* Agents List */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto min-h-[400px]">
              {fetchingData ? (
                <div className="p-12 flex justify-center text-blue-600">
                   <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                </div>
              ) : agents.length > 0 ? (
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4">Name</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4">Contact</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/3">Company & Location</th>
                      <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {agents.map(agent => {
                      const hasIssued = issuedAgentIds.has(String(agent._id));
                      return (
                      <tr
                        key={agent._id}
                        className={`transition-colors ${hasIssued && !editMode ? 'bg-gray-50' : 'hover:bg-gray-50'}`}
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">{getAgentDisplayName(agent)}</div>
                          <div className="text-sm text-gray-500">ID: {agent.uniqueId}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">{agent.phone || 'N/A'}</div>
                          <div className="text-sm text-gray-500">{agent.email}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm font-medium text-gray-900">{agent.companyName || 'N/A'}</div>
                            <div className="text-sm text-gray-500">{[(agent.city || agent.state), agent.country].filter(Boolean).join(', ') || 'Location N/A'}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-center">
                          <button
                            onClick={() => handleSelectAgent(agent)}
                            disabled={hasIssued && !editMode}
                            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                                hasIssued && !editMode
                                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                : 'bg-blue-50 text-blue-600 hover:bg-blue-100'
                              }`}
                          >
                            {editMode && hasIssued ? "Modify" : "Select"}
                          </button>
                        </td>
                      </tr>
                    )})}
                  </tbody>
                </table>
              ) : (
                <div className="p-16 text-center text-gray-500">
                  <div className="mb-4 flex justify-center"><FiSearch size={32} className="text-gray-300" /></div>
                  <div className="text-lg font-medium text-gray-700">No Agents Found</div>
                  <p className="text-sm mt-1">Try adjusting your filters or search term.</p>
                </div>
              )}
            </div>

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <div className="bg-gray-50 px-4 py-3 border-t border-gray-200 sm:px-6">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="text-sm text-gray-700 text-center sm:text-left">
                    Showing <span className="font-medium">{((pagination.page - 1) * pagination.limit) + 1}</span> to <span className="font-medium">{Math.min(pagination.page * pagination.limit, pagination.total)}</span> of <span className="font-medium">{pagination.total}</span> results
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5 md:space-x-2">
                    <button
                      onClick={() => fetchAgents(pagination.page - 1)}
                      disabled={pagination.page <= 1}
                      className={`px-3 py-1 border border-gray-300 rounded text-sm text-gray-700 ${pagination.page <= 1 ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-50 cursor-pointer'}`}
                    >
                      Previous
                    </button>
                    
                    {(() => {
                      const pages = [];
                      const { totalPages, page: currentPage } = pagination;
                      
                      if (totalPages > 0) {
                        pages.push(
                          <button key={1} onClick={() => fetchAgents(1)} className={`px-3 py-1 border rounded text-sm ${currentPage === 1 ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'}`}>1</button>
                        );
                      }
                      if (currentPage > 3) {
                        pages.push(<span key="el1" className="px-2 py-1 text-gray-500">...</span>);
                      }
                      for (let i = Math.max(2, currentPage - 1); i <= Math.min(totalPages - 1, currentPage + 1); i++) {
                        pages.push(
                          <button key={i} onClick={() => fetchAgents(i)} className={`px-3 py-1 border rounded text-sm ${currentPage === i ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'}`}>{i}</button>
                        );
                      }
                      if (currentPage < totalPages - 2) {
                        pages.push(<span key="el2" className="px-2 py-1 text-gray-500">...</span>);
                      }
                      if (totalPages > 1) {
                        pages.push(
                          <button key={totalPages} onClick={() => fetchAgents(totalPages)} className={`px-3 py-1 border rounded text-sm ${currentPage === totalPages ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'}`}>{totalPages}</button>
                        );
                      }
                      return pages;
                    })()}

                    <button
                      onClick={() => fetchAgents(pagination.page + 1)}
                      disabled={pagination.page >= pagination.totalPages}
                      className={`px-3 py-1 border border-gray-300 rounded text-sm text-gray-700 ${pagination.page >= pagination.totalPages ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-50 cursor-pointer'}`}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {currentStep === 2 && (
        <div className="w-full">
           <button 
             onClick={() => setCurrentStep(1)}
             className="mb-4 flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-blue-600 transition-colors"
           >
             <FiArrowLeft /> Back to Agent Selection
           </button>

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 md:p-8 w-full">
            <div className="mb-6 pb-6 border-b border-gray-200">
                <h3 className="text-xl font-bold text-gray-800">Issuance Details</h3>
                <p className="text-sm text-gray-500 mt-1">Review agent details and customize the document.</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                  {editMode ? "Modifying for Agent:" : "Selected Agent:"}
                </div>
                <div className="text-lg font-bold text-gray-900">{getAgentDisplayName(selectedAgent)}</div>
                <div className="text-sm font-medium text-blue-600 mt-0.5">{selectedAgent?.companyName || getAgentDisplayName(selectedAgent)}</div>
                <div className="mt-3 flex flex-col sm:flex-row flex-wrap gap-4 text-sm text-gray-600">
                  <div className="flex items-center gap-1.5 break-all">
                    <FiMail className="text-gray-400 shrink-0" /> 
                    <span className="break-all">{selectedAgent?.email}</span>
                  </div>
                  {selectedAgent?.phone && (
                    <div className="flex items-center gap-1.5">
                      <FiClock className="rotate-90 text-gray-400" /> {selectedAgent?.phone}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Reference Number <span className="text-red-500">*</span></label>
                    <input
                        type="text"
                        placeholder="e.g. 100/OP-10-447"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                        required
                        value={formData.refNoValue}
                        onChange={(e) => setFormData({ ...formData, refNoValue: e.target.value })}
                    />
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Effective Date <span className="text-red-500">*</span></label>
                    <input
                        type="date"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                        required
                        value={formData.date}
                        onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    />
                </div>
              </div>

              <div className="space-y-3 pt-4">
                <label className="flex items-start gap-3 cursor-pointer">
                  <div className="flex items-center h-5">
                    <input
                        type="checkbox"
                        className="w-4 h-4 border-gray-300 rounded text-blue-600 focus:ring-blue-500 mt-0.5 cursor-pointer"
                        checked={formData.issueDocument}
                        onChange={(e) => setFormData({ ...formData, issueDocument: e.target.checked })}
                    />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-gray-900">Generate PDF Document</div>
                    <div className="text-sm text-gray-500 mt-0.5">Creates a formal authorization letter based on the selected template.</div>
                  </div>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                    <div className="flex items-center h-5">
                        <input
                            type="checkbox"
                            className="w-4 h-4 border-gray-300 rounded text-blue-600 focus:ring-blue-500 mt-0.5 cursor-pointer"
                            checked={formData.sendInMail}
                            onChange={(e) => setFormData({ ...formData, sendInMail: e.target.checked })}
                        />
                    </div>
                    <div>
                        <div className="text-sm font-medium text-gray-900 flex items-center gap-1.5">
                            Send to Agent via Email
                        </div>
                        <div className="text-sm text-gray-500 mt-0.5">Automatically emails the generated PDF to the agent's primary email.</div>
                    </div>
                </label>
              </div>

              <div className="pt-4 border-t border-gray-200">
                <button
                    type="submit"
                    disabled={loading || !template}
                    className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white px-6 py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
                >
                    {loading ? (
                       <><div className="w-4 h-4 border-2 border-white/60 border-t-white rounded-full animate-spin" /> Processing...</>
                    ) : editMode ? (
                        <><FiEdit2 size={16} /> Update & Re-issue</>
                    ) : (
                        <><FiCheck size={16} /> Save & Process Document</>
                    )}
                </button>
                {!template && (
                  <p className="text-sm font-medium text-red-500 mt-2">
                    Cannot issue: Authorization Letter template is missing from settings.
                  </p>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default IssueAuthorizationPage;
