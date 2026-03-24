import React, { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { 
  Search, Check, ArrowLeft, Clock, Mail, FileText, 
  MapPin, User, Filter, RefreshCw, ChevronRight, Hash, Calendar, Shield, X
} from 'lucide-react';
import { format } from 'date-fns';
import PageHeader from '../../../components/layout/PageHeader';
import { documentService } from '../../../services/documentService';
import { agentService } from '../../../services/agentService';
import { studentService } from '../../../services/studentService';
import documentTemplateService from '../../../services/documentTemplateService';
import apiClient from '../../../services/apiClient';
import { useToast } from '../../../components/ui/toast';

const IssueAdmissionLetterPage = () => {
  const [students, setStudents] = useState([]);
  const [filteredStudents, setFilteredStudents] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");

  const [selectedStudent, setSelectedStudent] = useState(null);
  const [template, setTemplate] = useState(null);
  const [loading, setLoading] = useState(false);
  const [fetchingData, setFetchingData] = useState(false);

  // Filter State
  const [draftFilters, setDraftFilters] = useState({
    country: "",
    state: "",
    city: "",
    agentId: ""
  });

  const [appliedFilters, setAppliedFilters] = useState({
    country: "",
    state: "",
    city: "",
    agentId: ""
  });

  const [locations, setLocations] = useState({ countries: [], states: [], cities: [] });
  const [agents, setAgents] = useState([]);

  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    hexNo: "",
    issueDocument: true,
    sendInMail: false
  });

  const toast = useToast();
  const navigate = useNavigate();

  // 1. Fetch Locations (Cascading) - Stays reactive to draft for selection
  useEffect(() => {
    const fetchLocations = async () => {
      try {
        const res = await agentService.getUniqueLocations({
          country: draftFilters.country,
          state: draftFilters.state
        });
        if (res?.success) {
          setLocations(res.data);
        }
      } catch (err) {
        console.error('Failed to fetch agent locations', err);
      }
    };
    fetchLocations();
  }, [draftFilters.country, draftFilters.state]);

  // 2. Fetch Agents (Based on Locations) - Stays reactive to draft for selection
  useEffect(() => {
    const fetchAgents = async () => {
      try {
        const params = {
          country: draftFilters.country,
          state: draftFilters.state,
          city: draftFilters.city,
          status: 'approved',
          limit: 1000
        };
        const res = await agentService.getAgents(params);
        if (res?.success) {
          setAgents(res.data || []);
        }
      } catch (err) {
        console.error('Failed to fetch agents', err);
      }
    };
    fetchAgents();
  }, [draftFilters.country, draftFilters.state, draftFilters.city]);

  // 3. Fetch Students (Based on APPLIED Filters or Global)
  const fetchStudents = useCallback(async () => {
    try {
      setFetchingData(true);
      const isFilterActive = !!(appliedFilters.country || appliedFilters.state || appliedFilters.city || appliedFilters.agentId);
      
      const params = {
        limit: 1000,
        agent_id: appliedFilters.agentId,
        country: appliedFilters.country,
        state: appliedFilters.state,
        city: appliedFilters.city
      };
      
      // Global search if no filters active
      if (!isFilterActive && searchQuery.length > 2) {
        params.search = searchQuery;
      }

      const res = await studentService.getStudents(params);
      if (res.success) {
        setStudents(res.data || []);
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to load students");
    } finally {
      setFetchingData(false);
    }
  }, [appliedFilters, searchQuery, toast]);

  // Reactive Fetching: Filters
  useEffect(() => {
    fetchStudents();
  }, [appliedFilters]);

  // Reactive Fetching: Global Search (Debounced)
  useEffect(() => {
    const isFilterActive = !!(appliedFilters.country || appliedFilters.state || appliedFilters.city || appliedFilters.agentId);
    if (isFilterActive) return; // Local filtering handles search when filters are active

    const handler = setTimeout(() => {
      fetchStudents();
    }, 400);

    return () => clearTimeout(handler);
  }, [searchQuery, appliedFilters]); // Need appliedFilters to know if search should be global

  // 4. Handle "Apply" and "Reset"
  const handleApplyFilters = () => {
    setAppliedFilters({ ...draftFilters });
    setSelectedStudent(null);
    toast.success("Filters applied");
  };

  const handleResetFilters = () => {
    const empty = { country: "", state: "", city: "", agentId: "" };
    setDraftFilters(empty);
    setAppliedFilters(empty);
    setSearchQuery("");
    setSelectedStudent(null);
    toast.info("Filters reset");
  };

  // 5. Local Filtering (within fetched results)
  useEffect(() => {
    const query = searchQuery.toLowerCase();
    const isFilterActive = appliedFilters.country || appliedFilters.state || appliedFilters.city || appliedFilters.agentId;

    if (isFilterActive || searchQuery.length <= 2) {
        const filtered = students.filter(student => {
            const name = `${student.firstName} ${student.lastName}`.toLowerCase();
            const email = (student.email || "").toLowerCase();
            const passport = (student.passportNumber || "").toLowerCase();
            const uniqueId = (student.uniqueId || "").toLowerCase();

            return name.includes(query) ||
                email.includes(query) ||
                passport.includes(query) ||
                uniqueId.includes(query);
        });
        setFilteredStudents(filtered);
    } else {
        setFilteredStudents(students);
    }
  }, [searchQuery, students, appliedFilters]);

  // 6. Fetch Template
    useEffect(() => {
        const fetchTemplate = async () => {
            try {
                // Using service for consistency and better error handling
                const res = await documentTemplateService.getTemplates();
                if (res.success && res.data) {
                    console.log("Fetched templates:", res.data); // Helpful for user if they check console
                    
                    // Priority 1: Exact match with either common spelling
                    let admissionTemplate = res.data.find(t => 
                        t.templateName === 'Addmission Letter' || 
                        t.templateName === 'Admission Letter'
                    );

                    // Priority 2: Case-insensitive regex match
                    if (!admissionTemplate) {
                        admissionTemplate = res.data.find(t =>
                            /admi[s]{1,2}ion[ -]?letter/i.test(t.templateName)
                        );
                    }

                    if (admissionTemplate) {
                        setTemplate(admissionTemplate);
                        console.log("Selected template:", admissionTemplate.templateName);
                    } else {
                        console.warn("No matching admission letter template found in:", res.data.map(t => t.templateName));
                    }
                }
            } catch (error) {
                console.error("Failed to load template:", error);
                toast.error("Failed to load document templates. Please refresh the page.");
            }
        };
        fetchTemplate();
    }, []);

  const handleDraftFilterChange = (key, value) => {
    setDraftFilters(prev => {
        const newFilters = { ...prev, [key]: value };
        if (key === 'country') { newFilters.state = ""; newFilters.city = ""; newFilters.agentId = ""; }
        if (key === 'state') { newFilters.city = ""; newFilters.agentId = ""; }
        if (key === 'city') { newFilters.agentId = ""; }
        return newFilters;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedStudent || !template) return;
    if (!formData.hexNo) {
        toast.warning("Please enter a Ref No.");
        return;
    }

    try {
      setLoading(true);
      const res = await documentService.issueAdmissionLetter({
        ...formData,
        studentId: selectedStudent._id,
        templateId: template._id
      });

      if (res.success) {
        toast.success("Admission Letter generated successfully!");
        navigate('/documents/Admision-Letter');
      }
    } catch (error) {
      toast.error(error.message || "Failed to process document");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6">
      <PageHeader 
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Admission Letters', link: '/documents/Admision-Letter' },
          { label: 'Issue New' }
        ]}
        backPath="/documents/Admision-Letter"
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Issue Admission Letter</h1>
          <p className="text-[12px] sm:text-sm text-gray-500 font-medium max-w-lg">Generate and send official admission letters to students.</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm mb-6 flex flex-col gap-4">
        <div className="flex items-center gap-2">
            <Filter size={18} className="text-blue-600" />
            <h2 className="text-lg font-semibold text-gray-900">Advanced Filters</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-3 bg-gray-50/50 rounded-lg border border-gray-100/50">
          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-widest">Country</label>
            <select
              value={draftFilters.country}
              onChange={(e) => handleDraftFilterChange('country', e.target.value)}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
            >
              <option value="">All Countries</option>
              {locations.countries.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-widest">State</label>
            <select
              value={draftFilters.state}
              onChange={(e) => handleDraftFilterChange('state', e.target.value)}
              disabled={!draftFilters.country}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700 disabled:opacity-50"
            >
              <option value="">All States</option>
              {locations.states.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-widest">City</label>
            <select
              value={draftFilters.city}
              onChange={(e) => handleDraftFilterChange('city', e.target.value)}
              disabled={!draftFilters.state}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700 disabled:opacity-50"
            >
              <option value="">All Cities</option>
              {locations.cities.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-widest text-nowrap">Recruitment Partner</label>
            <select
              value={draftFilters.agentId}
              onChange={(e) => handleDraftFilterChange('agentId', e.target.value)}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
            >
              <option value="">All Agents</option>
              {agents.map(a => (
                <option key={a._id} value={a._id}>
                    {a.companyName || `${a.firstName} ${a.lastName}`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-3 pt-2">
          <button
            onClick={handleResetFilters}
            className="w-full sm:w-auto px-4 py-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-bold rounded-lg transition-all text-xs flex items-center justify-center gap-2"
          >
            <X size={14} />
            Reset Filters
          </button>
          <button
            onClick={handleApplyFilters}
            className="w-full sm:w-auto px-8 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-all text-xs flex items-center justify-center gap-2 shadow-md shadow-blue-100"
          >
            <Check size={14} />
            Apply Filters
          </button>
        </div>

        <div className="relative group">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <Search className="h-5 w-5 text-gray-400 group-focus-within:text-blue-500 transition-colors" />
          </div>
          <input
            type="text"
            placeholder="Search students by name, email, passport or unique ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="block w-full pl-11 pr-32 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all shadow-sm"
          />
          <div className="absolute inset-y-0 right-0 pr-4 hidden sm:flex items-center pointer-events-none">
            <span className="text-[10px] font-bold text-gray-400 border border-gray-200 px-1.5 py-0.5 rounded-lg uppercase tracking-tight bg-white">
              {Boolean(appliedFilters.country || appliedFilters.agentId) ? 'Scoped Search' : 'Global Search'}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Student List */}
        <div className="lg:col-span-2 order-1 lg:order-1">
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden h-full min-h-[400px] lg:min-h-[600px] flex flex-col">
            <div className="flex-1 overflow-x-auto overflow-y-auto">
              <table className="w-full min-w-[700px] divide-y divide-gray-200">
                <thead className="bg-gray-50 sticky top-0 z-10">
                  <tr>
                    <th className="px-4 md:px-6 py-3 text-left text-[11px] font-bold text-gray-400 uppercase tracking-widest">Student Details</th>
                    <th className="px-6 py-3 text-left text-[11px] font-bold text-gray-400 uppercase tracking-widest">Email</th>
                    <th className="px-6 py-3 text-left text-[11px] font-bold text-gray-400 uppercase tracking-widest">Phone</th>
                    <th className="px-4 md:px-6 py-3 text-right text-[11px] font-bold text-gray-400 uppercase tracking-widest">Action</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {fetchingData && students.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="px-6 py-12 text-center text-gray-400 font-medium animate-pulse uppercase text-[10px] tracking-widest font-bold">Loading students...</td>
                    </tr>
                  ) : filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="px-6 py-12 text-center text-gray-400 font-medium uppercase text-[10px] tracking-widest font-bold">No students found</td>
                    </tr>
                  ) : filteredStudents.map(student => (
                    <tr
                      key={student._id}
                      className={`hover:bg-gray-50 transition-colors cursor-pointer group ${selectedStudent?._id === student._id ? 'bg-blue-50/50' : ''}`}
                      onClick={() => setSelectedStudent(student)}
                    >
                      <td className="px-4 md:px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                            <div>
                                <div className="text-[10px] font-bold text-blue-600 uppercase tracking-widest mb-0.5">
                                    {student.uniqueId}
                                </div>
                                <div className="text-[14px] font-bold text-gray-900 flex items-center gap-2 leading-tight">
                                    {student.firstName} {student.lastName}
                                    {selectedStudent?._id === student._id && <Check size={14} className="text-blue-600 shrink-0" />}
                                </div>
                            </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-[14px] font-medium text-gray-600">
                        {student.email}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-[14px] font-medium text-gray-600">
                        {student.phone || 'N/A'}
                      </td>
                      <td className="px-4 md:px-6 py-4 text-right whitespace-nowrap">
                        <button className={`px-4 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${selectedStudent?._id === student._id ? 'bg-blue-600 text-white shadow-md shadow-blue-100' : 'bg-gray-100 text-gray-600 group-hover:bg-blue-50 group-hover:text-blue-600'}`}>
                          {selectedStudent?._id === student._id ? 'Selected' : 'Select'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: Issuance Form */}
        <div className="order-2 lg:order-2">
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 md:p-6 lg:sticky lg:top-6">
            <div className="flex items-center gap-2 mb-6 pb-4 border-b border-gray-50">
                <FileText size={20} className="text-blue-600" />
                <h2 className="text-lg font-bold text-gray-800">Issuance Details</h2>
            </div>

            {!selectedStudent ? (
              <div className="py-12 flex flex-col items-center justify-center text-center opacity-50">
                <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-3">
                    <ArrowLeft size={20} className="text-gray-400" />
                </div>
                <p className="text-sm font-semibold text-gray-500 px-4">Select a student from the list to start issuance.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Selected Student Summary */}
                <div className="p-4 bg-gray-50 rounded-xl border border-gray-200/50">
                    <div className="text-[10px] font-bold text-gray-400 uppercase mb-2 tracking-widest">Target Student</div>
                    <div className="text-base font-bold text-gray-900">{selectedStudent.firstName} {selectedStudent.lastName}</div>
                    <div className="mt-2 space-y-1">
                        <div className="flex items-center gap-1.5 text-[14px] text-gray-500 font-medium">
                            <Mail size={12} /> {selectedStudent.email}
                        </div>
                        {selectedStudent.passportNumber && (
                            <div className="flex items-center gap-1.5 text-xs text-gray-500 font-medium">
                                <Shield size={12} /> {selectedStudent.passportNumber}
                            </div>
                        )}
                    </div>
                </div>

                {/* Form Fields */}
                <div className="space-y-4">
                    <div>
                        <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-widest">Reference Number (HEX_NO)</label>
                        <div className="relative">
                            <Hash className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                            <input
                            type="text"
                            required
                            placeholder="e.g., HEX-2024-001"
                            className="w-full pl-9 pr-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-bold"
                            value={formData.hexNo}
                            onChange={(e) => setFormData({ ...formData, hexNo: e.target.value })}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-widest">Issue Date (TO_DATE)</label>
                        <div className="relative">
                            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                            <input
                            type="date"
                            required
                            className="w-full pl-9 pr-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-bold"
                            value={formData.date}
                            onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                            />
                        </div>
                    </div>
                </div>

                {/* Action Options */}
                <div className="space-y-2 pt-2">
                    <label className="flex items-center gap-3 p-3 bg-white border border-gray-100 rounded-xl hover:bg-gray-50 transition-all cursor-pointer group">
                        <input
                            type="checkbox"
                            className="w-5 h-5 text-blue-600 rounded border-gray-300 focus:ring-blue-500 cursor-pointer"
                            checked={formData.issueDocument}
                            onChange={(e) => setFormData({ ...formData, issueDocument: e.target.checked })}
                        />
                        <div className="flex flex-col">
                            <span className="text-[14px] font-bold text-gray-900 group-hover:text-blue-600 transition-colors">Generate & Issue</span>
                            <span className="text-[11px] text-gray-400 font-medium">Save to student documents</span>
                        </div>
                    </label>

                    <label className="flex items-center gap-3 p-3 bg-white border border-gray-100 rounded-xl hover:bg-gray-50 transition-all cursor-pointer group">
                        <input
                            type="checkbox"
                            className="w-5 h-5 text-blue-600 rounded border-gray-300 focus:ring-blue-500 font-bold cursor-pointer"
                            checked={formData.sendInMail}
                            onChange={(e) => setFormData({ ...formData, sendInMail: e.target.checked })}
                        />
                        <div className="flex flex-col">
                            <span className="text-[14px] font-bold text-gray-900 group-hover:text-blue-600 transition-colors">Send via Email</span>
                            <span className="text-[11px] text-gray-400 font-medium">Notification to student with attachment</span>
                        </div>
                    </label>
                </div>

                <div className="pt-4">
                    <button
                        type="submit"
                        disabled={loading || !template}
                        className="w-full flex items-center justify-center gap-2 px-6 py-4 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-100 disabled:text-gray-400 text-white font-bold rounded-xl transition duration-200 cursor-pointer shadow-lg shadow-blue-100 uppercase text-xs tracking-widest"
                    >
                        {loading ? <RefreshCw className="animate-spin" size={16} /> : <Check size={16} />}
                        <span>{loading ? 'Processing...' : 'Issue Document'}</span>
                    </button>
                    {!template && !fetchingData && (
                        <p className="text-[10px] text-red-500 font-bold text-center mt-3 uppercase tracking-tighter">
                            Template not found. Please contact support.
                        </p>
                    )}
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default IssueAdmissionLetterPage;
