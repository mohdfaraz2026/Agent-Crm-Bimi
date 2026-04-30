import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FiSearch, FiCheck, FiArrowLeft, FiClock, FiMail, FiFileText, FiEdit2, FiUser, FiHome } from 'react-icons/fi';
import { Filter, RefreshCw } from 'lucide-react';
import PageHeader from '../../../components/layout/PageHeader';
import { subAgentAuthorizationService } from '../../../services/subAgentAuthorizationService';
import { agentStaffService } from '../../../services/agentStaffService';
import agentService from '../../../services/agentService';
import SearchableSelect from '../../../components/ui/SearchableSelect';
import apiClient from '../../../services/apiClient';
import { useToast } from '../../../components/ui/toast';

const IssueSubAgentAuthorizationPage = () => {
  const [staff, setStaff] = useState([]);
  
  // Filter state
  const [filterInputs, setFilterInputs] = useState({
    search: '',
    agentId: ''
  });
  const [appliedFilters, setAppliedFilters] = useState({
    search: '',
    agentId: ''
  });
  
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

  const [selectedStaff, setSelectedStaff] = useState(null);
  const [template, setTemplate] = useState(null);
  const [loading, setLoading] = useState(false);
  const [fetchingData, setFetchingData] = useState(true);
  const [fetchingAgents, setFetchingAgents] = useState(false);
  const [allAgents, setAllAgents] = useState([]);
  const [editMode, setEditMode] = useState(false);
  const [currentStep, setCurrentStep] = useState(1); // 1: Select Staff, 2: Issuance Details

  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    refNoValue: "",
    generatePDF: true,
    sendInMail: false
  });

  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const editId = queryParams.get('edit');

  useEffect(() => {
    fetchInitialData();
    fetchAllAgents();
  }, [editId]);

  useEffect(() => {
    fetchStaff(1);
  }, [appliedFilters]);

  const fetchInitialData = async () => {
    try {
      setFetchingData(true);
      setEditMode(!!editId);

      // Fetch "Authorization Letter" Template (Reusable for sub-agents or specialized one if needed)
      const templatesRes = await apiClient.get('/document-templates');
      let foundTemplate = null;
      if (templatesRes.data.success) {
        // Look for sub-agent specialized template first
        foundTemplate = templatesRes.data.data.find(t =>
          t.templateName.toLowerCase().includes('sub agent') || 
          t.templateName.toLowerCase().includes('agent team')
        );
        
        // Fallback to general authorization letter
        if (!foundTemplate) {
          foundTemplate = templatesRes.data.data.find(t =>
            t.templateName.toLowerCase().includes('authorization letter')
          );
        }

        if (foundTemplate) {
          setTemplate(foundTemplate);
        }
      }

      // Handle direct edit mode
      if (editId) {
          const docsRes = await subAgentAuthorizationService.getIssuedDocuments();
          if (docsRes.success) {
              const editingLetter = docsRes.data.find(doc => doc._id === editId);
              if (editingLetter) {
                // Fetch staff details
                const staffId = editingLetter.subAgentId?._id || editingLetter.subAgentId;
                // Since there is no getStaffById, we might need to find it in the list or add a route
                // For now, let's assume we can find it or use the populated data from docsRes if available
                setSelectedStaff({
                    _id: staffId,
                    firstName: editingLetter.subAgentName.split(' ')[0],
                    lastName: editingLetter.subAgentName.split(' ').slice(1).join(' '),
                    email: editingLetter.subAgentId?.email,
                    uniqueId: editingLetter.subAgentId?.uniqueId,
                    agent_id: editingLetter.agentId
                });
                
                setFormData(prev => ({
                    ...prev,
                    date: new Date(editingLetter.date).toISOString().split('T')[0],
                    refNoValue: editingLetter.refNoValue || "",
                    generatePDF: true,
                    sendInMail: editingLetter.mailStatus !== 'n/a'
                }));
                setCurrentStep(2);
              }
          }
      } else if (foundTemplate) {
        fetchNextRefNo(foundTemplate._id);
      }
    } catch {
      toast.error('Failed to load initial data');
    } finally {
      setFetchingData(false);
    }
  };

  const [agentPagination, setAgentPagination] = useState({ page: 1, totalPages: 1, hasMore: false });

  const fetchAllAgents = async (page = 1, isMore = false) => {
    try {
      if (isMore) setFetchingAgents(true);
      else setFetchingData(true);

      const res = await agentService.getAgents({ 
        page,
        limit: 50
      });

      if (res.success) {
        const newOptions = (res.data || []).map(a => ({
          value: a._id,
          triggerLabel: a.companyName || a.fullName || `${a.firstName} ${a.lastName}`,
          label: (
            <div className="flex flex-col py-0.5 text-xs text-gray-700 leading-relaxed">
              <div>ID: {a.uniqueId || 'N/A'}</div>
              <div>Name: {a.fullName || `${a.firstName || ''} ${a.lastName || ''}`.trim() || 'N/A'}</div>
              <div>Company: {a.companyName || 'N/A'}</div>
              <div>Phone: {a.countryCode ? `${a.countryCode} ` : ''}{a.phone || 'N/A'}</div>
              <div>Email: {a.email || 'N/A'}</div>
            </div>
          )
        }));

        if (isMore) {
          setAllAgents(prev => [...prev, ...newOptions]);
        } else {
          setAllAgents(newOptions);
        }

        setAgentPagination({
          page: res.pagination?.page || page,
          totalPages: res.pagination?.totalPages || 1,
          hasMore: (res.pagination?.page || page) < (res.pagination?.totalPages || 1)
        });
      }
    } catch (err) {
      console.error('Failed to fetch agents', err);
    } finally {
      setFetchingAgents(false);
      setFetchingData(false);
    }
  };

  const handleLoadMoreAgents = () => {
    if (agentPagination.hasMore && !fetchingAgents) {
      fetchAllAgents(agentPagination.page + 1, true);
    }
  };

  const fetchNextRefNo = async (templateId) => {
    try {
      const res = await subAgentAuthorizationService.getNextRefNo(templateId);
      if (res.success && res.nextRef) {
        setFormData(prev => ({ ...prev, refNoValue: res.nextRef }));
      }
    } catch (err) {
      console.error('Failed to fetch next reference number', err);
    }
  };

  const fetchStaff = async (page = 1) => {
    try {
      setFetchingData(true);
      const params = {
        page,
        limit: pagination.limit,
        search: appliedFilters.search,
        agentId: appliedFilters.agentId
      };
      
      const res = await agentStaffService.getStaffForAdmin(params);
      if (res.success) {
        setStaff(res.data || []);
        setPagination({
            ...pagination,
            page: res.pagination?.currentPage || page,
            total: res.pagination?.total || 0,
            totalPages: res.pagination?.totalPages || 0,
        });
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to fetch staff list');
    } finally {
      setFetchingData(false);
    }
  };

  const handleApplyFilter = () => {
    setAppliedFilters({ ...filterInputs });
  };

  const handleResetFilter = () => {
    const emptyFilters = { search: '', agentId: '' };
    setFilterInputs(emptyFilters);
    setAppliedFilters(emptyFilters);
  };

  const handleSelectStaff = (member) => {
    setSelectedStaff(member);
    setCurrentStep(2);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedStaff || !template) return;

    try {
      setLoading(true);
      const res = await subAgentAuthorizationService.issueDocument({
        ...formData,
        id: editId, 
        subAgentId: selectedStaff._id,
        templateId: template._id
      });

      if (res.success) {
        toast.success("Sub-Agent Authorization Letter generated successfully!");
        navigate('/documents/authorization-sub-agent-letter');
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
          { label: 'Authorization For Sub-Agent', link: '/documents/authorization-sub-agent-letter' },
          { label: editMode ? 'Modify' : 'Issue New' }
        ]}
        backPath="/documents/authorization-sub-agent-letter"
      />

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">
          {editMode ? "Modify Sub-Agent Authorization" : "Issue New Sub-Agent Authorization"}
        </h1>
        <p className="text-gray-500 text-sm mt-1">
          {currentStep === 1 
            ? "Step 1: Search and select a sub-agent (agent staff)." 
            : "Step 2: Provide issuance details for the selected team member."}
        </p>
      </div>

      {currentStep === 1 && (
        <div className="space-y-6">
          {/* Filter Bar */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="flex items-center gap-2 mb-4">
              <Filter size={16} className="text-gray-500" />
              <h2 className="text-sm font-semibold text-gray-800">Search Sub-Agents</h2>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <div>
                <SearchableSelect
                  options={allAgents}
                  value={filterInputs.agentId}
                  onChange={(val) => setFilterInputs({ ...filterInputs, agentId: val })}
                  placeholder="Select Parent Agent"
                  searchPlaceholder="Search agency..."
                  triggerClassName="bg-gray-50/50 rounded-xl"
                  disabled={fetchingData && !fetchingAgents}
                  hasMore={agentPagination.hasMore}
                  loadingMore={fetchingAgents}
                  onLoadMore={handleLoadMoreAgents}
                />
              </div>

              <div className="relative">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <input
                  type="text"
                  placeholder="Search Sub-Agent..."
                  value={filterInputs.search}
                  onChange={(e) => setFilterInputs({ ...filterInputs, search: e.target.value })}
                  className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-gray-50/50"
                  onKeyDown={(e) => e.key === 'Enter' && handleApplyFilter()}
                />
              </div>

              <div className="flex gap-2">
                <button
                    onClick={handleResetFilter}
                    className="flex items-center justify-center gap-2 px-6 py-2 border border-gray-200 rounded-xl text-sm font-bold text-gray-600 hover:bg-gray-50 transition-all bg-white shadow-sm"
                >
                    <RefreshCw size={14} className={fetchingData ? 'animate-spin' : ''} />
                    Reset
                </button>
                <button
                    onClick={handleApplyFilter}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-xl text-sm font-bold transition-all shadow-md shadow-blue-200"
                >
                    Apply Filters
                </button>
              </div>
            </div>
          </div>

          {/* Staff List */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto min-h-[400px]">
              {fetchingData ? (
                <div className="p-12 flex justify-center text-blue-600">
                   <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                </div>
              ) : staff.length > 0 ? (
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/3">Staff Member</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/3">Parent Agency</th>
                      <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {staff.map(member => (
                      <tr key={member._id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">{member.firstName} {member.lastName}</div>
                          <div className="text-xs text-gray-500">ID: {member.uniqueId || 'N/A'}</div>
                          <div className="text-xs text-blue-600 mt-1">{member.email}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">{member.agent_id?.companyName || 'N/A'}</div>
                          <div className="text-xs text-gray-500">Agency ID: {member.agent_id?.uniqueId || 'N/A'}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-center">
                          <button
                            onClick={() => handleSelectStaff(member)}
                            className="bg-blue-50 text-blue-600 hover:bg-blue-100 px-4 py-1.5 rounded-lg text-sm font-medium transition-colors"
                          >
                            Select
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="p-16 text-center text-gray-500">
                  <div className="mb-4 flex justify-center"><FiUser size={32} className="text-gray-300" /></div>
                  <div className="text-lg font-medium text-gray-700">No Sub-Agents Found</div>
                  <p className="text-sm mt-1">Try adjusting your search term.</p>
                </div>
              )}
            </div>

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <div className="bg-gray-50 px-4 py-3 border-t border-gray-200 sm:px-6">
                 <div className="flex items-center justify-between">
                    <div className="text-sm text-gray-700">
                        Page <span className="font-medium">{pagination.page}</span> of <span className="font-medium">{pagination.totalPages}</span>
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={() => fetchStaff(pagination.page - 1)}
                            disabled={pagination.page <= 1}
                            className="px-3 py-1 border border-gray-300 rounded text-sm disabled:opacity-50"
                        >
                            Previous
                        </button>
                        <button
                            onClick={() => fetchStaff(pagination.page + 1)}
                            disabled={pagination.page >= pagination.totalPages}
                            className="px-3 py-1 border border-gray-300 rounded text-sm disabled:opacity-50"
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
             <FiArrowLeft /> Back to Sub-Agent Selection
           </button>

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 md:p-8 w-full">
            <div className="mb-6 pb-6 border-b border-gray-200">
                <h3 className="text-xl font-bold text-gray-800">Issuance Details</h3>
                <p className="text-sm text-gray-500 mt-1">Review team member details and customize the document.</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                    <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                    Sub-Agent Details:
                    </div>
                    <div className="text-lg font-bold text-gray-900">{selectedStaff?.firstName} {selectedStaff?.lastName}</div>
                    <div className="text-sm font-medium text-blue-600 mt-0.5">ID: {selectedStaff?.uniqueId}</div>
                    <div className="mt-2 text-sm text-gray-600 flex items-center gap-1.5">
                        <FiMail className="text-gray-400" /> {selectedStaff?.email}
                    </div>
                </div>

                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                    <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                    Parent Agency:
                    </div>
                    <div className="text-lg font-bold text-gray-900">{selectedStaff?.agent_id?.companyName}</div>
                    <div className="text-sm font-medium text-orange-600 mt-0.5">Agency ID: {selectedStaff?.agent_id?.uniqueId}</div>
                    <div className="mt-2 text-sm text-gray-600 flex items-center gap-1.5">
                        <FiHome className="text-gray-400" /> {selectedStaff?.agent_id?.country}
                    </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Reference Number <span className="text-red-500">*</span></label>
                    <input
                        type="text"
                        placeholder="e.g. STAFF-101"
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
                        checked={formData.generatePDF}
                        onChange={(e) => setFormData({ ...formData, generatePDF: e.target.checked })}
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
                            Send to Sub-Agent via Email
                        </div>
                        <div className="text-sm text-gray-500 mt-0.5">Automatically emails the generated PDF to the sub-agent's email.</div>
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
                        <><FiCheck size={16} /> Generate PDF & Issue</>
                    )}
                </button>
                {!template && (
                  <p className="text-sm font-medium text-red-500 mt-2">
                    Cannot issue: No Authorization Letter template found. Please check settings.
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

export default IssueSubAgentAuthorizationPage;
