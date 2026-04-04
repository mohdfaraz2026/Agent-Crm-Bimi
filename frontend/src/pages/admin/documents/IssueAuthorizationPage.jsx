import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FiSearch, FiCheck, FiArrowLeft, FiClock, FiMail, FiFileText, FiEdit2 } from 'react-icons/fi';
import { format } from 'date-fns';
import PageHeader from '../../../components/layout/PageHeader';
import { documentService } from '../../../services/documentService';
import apiClient from '../../../services/apiClient';
import { useToast } from '../../../components/ui/toast';

const IssueAuthorizationPage = () => {
  const [agents, setAgents] = useState([]);
  const [filteredAgents, setFilteredAgents] = useState([]);
  const [issuedAgentIds, setIssuedAgentIds] = useState(new Set());
  const [searchQuery, setSearchQuery] = useState("");

  const [selectedAgent, setSelectedAgent] = useState(null);
  const [template, setTemplate] = useState(null);
  const [loading, setLoading] = useState(false);
  const [fetchingData, setFetchingData] = useState(true);
  const [editMode, setEditMode] = useState(false);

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
    fetchAllData();
  }, []);

  useEffect(() => {
    const query = searchQuery.toLowerCase();
    const filtered = agents.filter(agent => {
      const uniqueId = (agent.uniqueId || "").toLowerCase();
      const name = `${agent.firstName} ${agent.lastName}`.toLowerCase();
      const email = (agent.email || "").toLowerCase();
      const company = (agent.companyName || "").toLowerCase();

      return uniqueId.includes(query) ||
        name.includes(query) ||
        email.includes(query) ||
        company.includes(query);
    });
    setFilteredAgents(filtered);
  }, [searchQuery, agents]);

  const fetchAllData = async () => {
    try {
      setFetchingData(true);
      setEditMode(!!editId);

      // 1. Fetch Issued Documents to prevent duplicates
      const docsRes = await documentService.getIssuedDocuments();
      const issuedIds = new Set();
      let editingLetter = null;

      if (docsRes.success) {
        docsRes.data.forEach(doc => {
          // Handle both populated object and ID string
          const docAgentId = doc.agentId?._id || doc.agentId;
          if (doc.status === 'issued') {
            issuedIds.add(String(docAgentId));
          }
          if (editId && doc._id === editId) {
            editingLetter = doc;
          }
        });
        setIssuedAgentIds(issuedIds);
      }

      // 2. Fetch Approved Agents
      const agentsRes = await apiClient.get('/agents?status=approved&limit=1000');
      if (agentsRes.data.success) {
        const allAgents = agentsRes.data.data;
        // If editing, allow the agent associated with this letter to be seen even if they have a letter
        const eligibleAgents = allAgents.filter(agent => {
          const agentIdStr = String(agent._id);
          const editingAgentId = editingLetter ? String(editingLetter.agentId?._id || editingLetter.agentId) : null;
          return !issuedIds.has(agentIdStr) || (editingAgentId && editingAgentId === agentIdStr);
        });
        setAgents(eligibleAgents);
        setFilteredAgents(eligibleAgents);

        if (editingLetter) {
          const targetId = String(editingLetter.agentId?._id || editingLetter.agentId);
          const agent = allAgents.find(a => String(a._id) === targetId);
          if (agent) {
            setSelectedAgent(agent);
            setFormData(prev => ({
              ...prev,
              date: new Date(editingLetter.date).toISOString().split('T')[0],
              refNoValue: editingLetter.refNoValue || "",
              sendInMail: editingLetter.mailStatus !== 'n/a'
            }));
          }
        }
      }

      // 3. Fetch "Authorization Letter" Template
      const templatesRes = await apiClient.get('/document-templates');
      if (templatesRes.data.success) {
        const authTemplate = templatesRes.data.data.find(t =>
          t.templateName.toLowerCase().includes('authorization letter')
        );
        if (authTemplate) {
          setTemplate(authTemplate);
        } else {
          toast.warning("Authorization Letter template not found.");
        }
      }
    } catch (error) {
      toast.error("Failed to load data");
      console.error(error);
    } finally {
      setFetchingData(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedAgent || !template) return;

    try {
      setLoading(true);
      const res = await documentService.issueDocument({
        ...formData,
        id: editId, // Pass the existing record ID if editing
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
    <div className="space-y-6">
      <PageHeader 
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Authorization Letters', link: '/documents/authorization-letter' },
          { label: editMode ? 'Modify' : 'Issue New' }
        ]}
        backPath="/documents/authorization-letter"
      />

      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-black text-gray-900 tracking-tight uppercase">
            {editMode ? "Modify Authorization" : "Issue New"}
          </h1>
          <p className="text-gray-500 text-sm font-medium mt-1">
            {editMode ? "Update details or re-issue document for the selected agent." : "Search and select an agent to issue a new authorization letter."}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Agent Search & Selection (Hidden in edit mode) */}
        {!editMode ? (
          <div className="lg:col-span-2 space-y-4">
            <div className="card glass-morphism overflow-hidden">
              <div className="p-4 border-b border-gray-100 flex items-center gap-4 bg-white/50">
                <div className="relative flex-1">
                  <FiSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search by ID, Name, Email, or Company..."
                    className="w-full pl-12 pr-4 py-3 bg-white border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 font-medium text-gray-700 shadow-sm"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>

              <div className="max-h-[600px] overflow-y-auto">
                {fetchingData ? (
                  <div className="p-8 text-center text-gray-500 font-medium animation-pulse">
                    Fetching eligible agents...
                  </div>
                ) : filteredAgents.length > 0 ? (
                  <table className="w-full text-left">
                    <thead className="bg-gray-50/50 text-xs font-black text-gray-400 uppercase tracking-widest sticky top-0">
                      <tr>
                        <th className="px-6 py-4">Agent Details</th>
                        <th className="px-6 py-4">Company</th>
                        <th className="px-6 py-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredAgents.map(agent => (
                        <tr
                          key={agent._id}
                          className={`hover:bg-indigo-50/30 transition-colors cursor-pointer ${selectedAgent?._id === agent._id ? 'bg-indigo-50/50' : ''}`}
                          onClick={() => setSelectedAgent(agent)}
                        >
                          <td className="px-6 py-4">
                            <div className="font-black text-gray-800">{agent.firstName} {agent.lastName}</div>
                            <div className="text-xs font-bold text-gray-400 uppercase tracking-tighter">ID: {agent.uniqueId} • {agent.email}</div>
                          </td>
                          <td className="px-6 py-4 font-bold text-gray-600">
                            {agent.companyName || `${agent.firstName} ${agent.lastName}`}
                          </td>
                          <td className="px-6 py-4 text-right">
                            <button
                              className={`px-4 py-2 rounded-xl font-black text-xs uppercase tracking-widest transition-all ${selectedAgent?._id === agent._id
                                  ? 'bg-indigo-600 text-white shadow-lg'
                                  : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
                                }`}
                            >
                              {selectedAgent?._id === agent._id ? "Selected" : "Select"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="p-12 text-center">
                    <div className="text-gray-300 mb-2 flex justify-center"><FiSearch size={48} /></div>
                    <div className="text-lg font-black text-gray-400">No Eligible Agents Found</div>
                    <p className="text-sm text-gray-400 max-w-xs mx-auto mt-2">
                      {searchQuery ? "Try a different search term." : "All approved agents already have an authorization letter issued."}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="lg:col-span-2 space-y-4">
            <div className="card glass-morphism p-8 flex flex-col items-center justify-center text-center space-y-4 border-2 border-dashed border-indigo-100">
              <div className="h-24 w-24 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-500 shadow-inner">
                <FiEdit2 size={40} />
              </div>
              <div>
                <h2 className="text-2xl font-black text-gray-900 uppercase tracking-tight">Editing Authorization</h2>
                <p className="text-gray-500 font-medium max-w-md mx-auto mt-2">
                  You are currently modifying the authorization letter for <strong>{selectedAgent?.firstName} {selectedAgent?.lastName}</strong>. 
                  The search list is hidden to focus on the specific update.
                </p>
              </div>
              <button 
                onClick={() => navigate('/documents/authorization-letter/issue')}
                className="px-6 py-2 bg-white text-indigo-600 border border-indigo-100 rounded-xl font-bold text-sm hover:bg-indigo-50 transition-all flex items-center gap-2"
              >
                <FiArrowLeft /> Select Different Agent
              </button>
            </div>
          </div>
        )}

        {/* Right Column: Issuance Form */}
        <div className="space-y-6">
          <div className="card glass-morphism p-6 space-y-6">
            <h3 className="text-xl font-black text-gray-800 flex items-center gap-2">
              <FiFileText className="text-indigo-600" />
              Issuance Details
            </h3>

            {!selectedAgent ? (
              <div className="p-8 border-2 border-dashed border-gray-200 rounded-3xl text-center">
                <p className="text-sm text-gray-400 font-bold">Please select an agent from the list to continue</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <div className="p-4 bg-indigo-50 rounded-2xl border border-indigo-100">
                  <div className="text-xs font-black text-indigo-400 uppercase tracking-widest mb-1">
                    {editMode ? "Modifying Agent" : "Selected Agent"}
                  </div>
                  <div className="font-black text-indigo-900">{selectedAgent.firstName} {selectedAgent.lastName}</div>
                  <div className="text-sm font-bold text-indigo-700">{selectedAgent.companyName || `${selectedAgent.firstName} ${selectedAgent.lastName}`}</div>
                  <div className="mt-2 space-y-0.5">
                    <div className="text-xs font-bold text-indigo-500 flex items-center gap-2">
                      <FiMail size={12} /> {selectedAgent.email}
                    </div>
                    {selectedAgent.phone && (
                      <div className="text-xs font-bold text-indigo-500 flex items-center gap-2">
                        <FiClock size={12} className="rotate-90" /> {selectedAgent.phone}
                      </div>
                    )}
                  </div>
                </div>

                  <div className="space-y-2">
                    <label className="text-sm font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                      <FiFileText className="text-indigo-600" />
                      Reference Number
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 100/OP-10-447"
                      className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 font-bold text-gray-700"
                      required
                      value={formData.refNoValue}
                      onChange={(e) => setFormData({ ...formData, refNoValue: e.target.value })}
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                      <FiClock className="text-indigo-600" />
                      Effective Date
                    </label>
                  <input
                    type="date"
                    className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 font-bold text-gray-700"
                    required
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  />
                </div>

                <div className="space-y-4 pt-2">
                  <label className="flex items-center gap-3 cursor-pointer group">
                    <input
                      type="checkbox"
                      className="w-5 h-5 rounded-lg border-2 border-gray-200 text-indigo-600 focus:ring-indigo-500 transition-all cursor-pointer"
                      checked={formData.issueDocument}
                      onChange={(e) => setFormData({ ...formData, issueDocument: e.target.checked })}
                    />
                    <span className="text-gray-700 font-bold group-hover:text-indigo-600 transition-colors">Generate PDF Document</span>
                  </label>

                  <label className="flex items-center gap-3 cursor-pointer group">
                    <input
                      type="checkbox"
                      className="w-5 h-5 rounded-lg border-2 border-gray-200 text-indigo-600 focus:ring-indigo-500 transition-all cursor-pointer"
                      checked={formData.sendInMail}
                      onChange={(e) => setFormData({ ...formData, sendInMail: e.target.checked })}
                    />
                    <span className="text-gray-700 font-bold group-hover:text-indigo-600 transition-colors flex items-center gap-2">
                      <FiMail size={16} />
                      Send to Agent via Email
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={loading || !template}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-400 text-white px-6 py-4 rounded-2xl font-black text-lg transition-all shadow-xl shadow-indigo-100 uppercase tracking-widest"
                >
                  {loading ? "Processing..." : editMode ? "Update & Re-issue" : "Save & Process"}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default IssueAuthorizationPage;
