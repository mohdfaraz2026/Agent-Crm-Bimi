import React, { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { 
  Search, Check, ArrowLeft, Clock, Mail, FileText, 
  MapPin, User, Filter, RefreshCw, ChevronRight, Hash, Calendar, Shield, X, GraduationCap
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
  const [searchQuery, setSearchQuery] = useState("");

  const [selectedStudent, setSelectedStudent] = useState(null);
  const [template, setTemplate] = useState(null);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetchingData, setFetchingData] = useState(false);
  const [fetchingApps, setFetchingApps] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);

  // Pagination State
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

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
    refNoLabel: "",
    applicationId: "",
    issueDocument: true,
    sendInMail: false
  });

  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const editId = new URLSearchParams(location.search).get('edit');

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

  // 3. Fetch Students (Server-driven pagination & search)
  const fetchStudents = useCallback(async (page = 1) => {
    try {
      setFetchingData(true);
      
      const params = {
        limit: pagination.limit,
        page: page,
        agent_id: appliedFilters.agentId,
        country: appliedFilters.country,
        state: appliedFilters.state,
        city: appliedFilters.city
      };
      
      // Send search query if there's meaningful input
      if (searchQuery && searchQuery.length > 2) {
        params.search = searchQuery;
      }

      const res = await studentService.getStudents(params);
      if (res.success) {
        setStudents(res.data || []);
        setPagination(prev => ({
          ...prev,
          page: res.pagination?.page || page,
          total: res.pagination?.total || 0,
          totalPages: res.pagination?.pages || Math.ceil((res.pagination?.total || 0) / prev.limit) || 0,
        }));
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to load students");
    } finally {
      setFetchingData(false);
    }
  }, [appliedFilters, searchQuery, pagination.limit, toast]);

  // Reactive Fetching: Filters changes
  useEffect(() => {
    fetchStudents(1);
  }, [appliedFilters]);

  // Reactive Fetching: Global Search (Debounced)
  useEffect(() => {
    if (searchQuery.length > 0 && searchQuery.length <= 2) return; // Wait until 3+ chars
    const handler = setTimeout(() => {
      fetchStudents(1);
    }, 400);

    return () => clearTimeout(handler);
  }, [searchQuery]);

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
    setCurrentStep(1);
    toast.info("Filters reset");
  };

  // 6. Fetch Applications when student is selected
  useEffect(() => {
    const fetchStudentApps = async () => {
      if (!selectedStudent) {
        setApplications([]);
        return;
      }
      try {
        setFetchingApps(true);
        const res = await apiClient.get(`/applications/student/${selectedStudent._id || selectedStudent.id}`);
        if (res.data?.success) {
          const apps = res.data.data?.applications || res.data.data || [];
          const appsArray = Array.isArray(apps) ? apps : [];
          setApplications(appsArray);
          
          // Auto-select ONLY if applicationId is not already set (e.g., in edit mode)
          setFormData(prev => {
            if (prev.applicationId) return prev; // Keep existing selection
            
            if (appsArray.length === 1) {
                return { ...prev, applicationId: appsArray[0]._id };
            }
            return { ...prev, applicationId: "" };
          });
        }
      } catch (err) {
        console.error("Failed to fetch student applications", err);
      } finally {
        setFetchingApps(false);
      }
    };
    fetchStudentApps();
  }, [selectedStudent]);

  // 7. Fetch Template & Handle Edit Mode
  useEffect(() => {
      const initPage = async () => {
          try {
              // 1. Fetch Template
              const res = await documentTemplateService.getTemplates();
              let admissionTemplate = null;
              if (res.success && res.data) {
                  admissionTemplate = res.data.find(t => 
                      t.templateName === 'Addmission Letter' || 
                      t.templateName === 'Admission Letter'
                  );

                  if (!admissionTemplate) {
                      admissionTemplate = res.data.find(t =>
                          /admi[s]{1,2}ion[ -]?letter/i.test(t.templateName)
                      );
                  }

                  if (admissionTemplate) {
                      setTemplate(admissionTemplate);
                      setFormData(prev => ({
                        ...prev,
                        refNoLabel: admissionTemplate.refNoLabel || admissionTemplate.layout?.topContent?.refLabel || ""
                      }));
                  }
              }

              // 2. Check for Edit Mode
              const queryParams = new URLSearchParams(window.location.search);
              const editId = queryParams.get('edit');

              if (editId) {
                try {
                  setLoading(true);
                  const docRes = await documentService.getIssuedAdmissionLetterById(editId);
                  if (docRes.success && docRes.data) {
                    const doc = docRes.data;
                    setSelectedStudent(doc.studentId);
                    setFormData(prev => ({
                      ...prev,
                      date: new Date(doc.date).toISOString().split('T')[0],
                      hexNo: doc.hexNo,
                      refNoLabel: doc.refNoLabel || prev.refNoLabel,
                      applicationId: doc.applicationId || ""
                    }));
                    setCurrentStep(2);
                  }
                } catch (err) {
                  console.error("Failed to fetch document for edit", err);
                  toast.error("Failed to load existing document details");
                } finally {
                  setLoading(false);
                }
              } else if (admissionTemplate) {
                // 3. Fetch next hexNo for NEW issuance
                try {
                  const nextRes = await apiClient.get(`/admission-letters/next-ref-no?templateId=${admissionTemplate._id}`);
                  if (nextRes.data.success) {
                    setFormData(prev => ({ ...prev, hexNo: nextRes.data.nextRef }));
                  }
                } catch (err) {
                  console.error("Failed to fetch next ref no", err);
                }
              }
          } catch (error) {
              console.error("Failed to load templates:", error);
              toast.error("Failed to load document templates. Please refresh the page.");
          }
      };
      initPage();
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
        id: editId,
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
    <div className="p-4 sm:p-6 w-full">
      <PageHeader 
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Admission Letters', link: '/documents/Admision-Letter' },
          { label: 'Issue New' }
        ]}
        backPath="/documents/Admision-Letter"
      />

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Issue Admission Letter</h1>
        <p className="text-sm text-gray-500 mt-1">
          {currentStep === 1 
            ? "Step 1: Search and select a student." 
            : "Step 2: Provide issuance details for the selected student."}
        </p>
      </div>

      {currentStep === 1 && (
        <div className="space-y-6">
          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm flex flex-col gap-4">
            <div className="flex items-center gap-2">
                <Filter size={16} className="text-gray-500" />
                <h2 className="text-sm font-semibold text-gray-800">Advanced Filters</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-white">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Country</label>
                <select
                  value={draftFilters.country}
                  onChange={(e) => handleDraftFilterChange('country', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                >
                  <option value="">All Countries</option>
                  {locations.countries.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
                <select
                  value={draftFilters.state}
                  onChange={(e) => handleDraftFilterChange('state', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                >
                  <option value="">All States</option>
                  {locations.states.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
                <select
                  value={draftFilters.city}
                  onChange={(e) => handleDraftFilterChange('city', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                >
                  <option value="">All Cities</option>
                  {locations.cities.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1 text-nowrap">Recruitment Partner</label>
                <select
                  value={draftFilters.agentId}
                  onChange={(e) => handleDraftFilterChange('agentId', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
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

            <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2 pt-2">
              <button
                onClick={handleResetFilters}
                className="w-full sm:w-auto px-4 py-2 border border-gray-300 hover:bg-gray-50 text-gray-700 font-medium rounded-lg transition-colors text-sm flex items-center justify-center gap-2"
              >
                <X size={14} />
                Reset
              </button>
              <button
                onClick={handleApplyFilters}
                className="w-full sm:w-auto px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors text-sm flex items-center justify-center gap-2"
              >
                <Check size={14} />
                Apply
              </button>
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="text"
                placeholder="Search students by name, email, passport or unique ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="block w-full pl-9 pr-32 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <div className="absolute inset-y-0 right-0 pr-3 hidden sm:flex items-center pointer-events-none">
                <span className="text-xs font-medium text-gray-400 bg-gray-50 border border-gray-200 px-2 py-0.5 rounded">
                   {Boolean(appliedFilters.country || appliedFilters.agentId) ? 'Scoped Search \u2714' : 'Global Search'}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden flex flex-col">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-[30%]">Student Details</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-[30%]">Contact</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-[25%]">Recruitment Partner</th>
                    <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider w-[15%]">Action</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200 text-sm">
                  {fetchingData && students.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="px-6 py-12 text-center text-gray-500 font-medium">Loading students...</td>
                    </tr>
                  ) : students.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="px-6 py-12 text-center text-gray-500 font-medium">No students found</td>
                    </tr>
                  ) : students.map(student => (
                    <tr
                      key={student._id}
                      className="hover:bg-gray-50 transition-colors"
                    >
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{student.firstName} {student.lastName}</div>
                        <div className="text-xs text-gray-500">ID: {student.uniqueId}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-700 break-all">{student.email}</div>
                        <div className="text-xs text-gray-500">{student.phone || 'N/A'}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">
                          {student.referredByName && student.referredByName !== student.referredBy ? (
                             <span>{student.referredByName}</span>
                          ) : student.addedByName ? (
                             <span>{student.addedByName}</span>
                          ) : (
                             <span className="text-gray-400">Direct</span>
                          )}
                        </div>
                        {student.referrerUniqueId && student.referrerUniqueId !== 'N/A' && (
                            <div className="text-xs text-gray-500">Ref: {student.referrerUniqueId}</div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-center whitespace-nowrap">
                        <button 
                          onClick={() => { setSelectedStudent(student); setCurrentStep(2); }}
                          className="px-4 py-1.5 rounded-lg text-sm font-medium transition-colors bg-blue-50 text-blue-600 hover:bg-blue-100"
                        >
                          Select
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {pagination.totalPages > 1 && (
              <div className="bg-gray-50 px-4 py-3 border-t border-gray-200 sm:px-6">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="text-sm text-gray-700 text-center sm:text-left">
                    Showing <span className="font-medium">{((pagination.page - 1) * pagination.limit) + 1}</span> to <span className="font-medium">{Math.min(pagination.page * pagination.limit, pagination.total)}</span> of <span className="font-medium">{pagination.total}</span> results
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5 md:space-x-2">
                    <button
                      onClick={() => fetchStudents(pagination.page - 1)}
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
                          <button key={1} onClick={() => fetchStudents(1)} className={`px-3 py-1 border rounded text-sm ${currentPage === 1 ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'}`}>1</button>
                        );
                      }
                      if (currentPage > 3) {
                        pages.push(<span key="el1" className="px-2 py-1 text-gray-500">...</span>);
                      }
                      for (let i = Math.max(2, currentPage - 1); i <= Math.min(totalPages - 1, currentPage + 1); i++) {
                        pages.push(
                          <button key={i} onClick={() => fetchStudents(i)} className={`px-3 py-1 border rounded text-sm ${currentPage === i ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'}`}>{i}</button>
                        );
                      }
                      if (currentPage < totalPages - 2) {
                        pages.push(<span key="el2" className="px-2 py-1 text-gray-500">...</span>);
                      }
                      if (totalPages > 1) {
                        pages.push(
                          <button key={totalPages} onClick={() => fetchStudents(totalPages)} className={`px-3 py-1 border rounded text-sm ${currentPage === totalPages ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer'}`}>{totalPages}</button>
                        );
                      }
                      return pages;
                    })()}

                    <button
                      onClick={() => fetchStudents(pagination.page + 1)}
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
             <ArrowLeft size={16} /> Back to Student Selection
           </button>

          <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-4 md:p-6 w-full">
            <div className="flex items-center gap-2 mb-6 pb-4 border-b border-gray-200">
                <FileText size={18} className="text-gray-500" />
                <h2 className="text-lg font-bold text-gray-800">Issuance Details</h2>
            </div>

            {selectedStudent && (
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Selected Student Summary */}
                <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                    <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Selected Student:</div>
                    <div className="text-lg font-bold text-gray-900">{selectedStudent.firstName} {selectedStudent.lastName}</div>
                    <div className="mt-2 space-y-1">
                        <div className="flex items-center gap-1.5 text-sm text-gray-600 flex-wrap">
                            <Mail size={14} className="text-gray-400 shrink-0" /> <span className="break-all">{selectedStudent.email}</span>
                        </div>
                        {selectedStudent.passportNumber && (
                            <div className="flex items-center gap-1.5 text-sm text-gray-600">
                                <Shield size={14} className="text-gray-400 shrink-0" /> {selectedStudent.passportNumber}
                            </div>
                        )}
                    </div>
                </div>

                {/* Application Selection (Multi-application support) */}
                <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">Link to Application <span className="text-red-500">*</span></label>
                    <div className="relative group">
                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors pointer-events-none">
                            <GraduationCap className="w-4 h-4" />
                        </div>
                        <select
                            className="w-full pl-9 pr-4 py-2 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-bold transition-all appearance-none"
                            required
                            value={formData.applicationId}
                            onChange={(e) => setFormData({ ...formData, applicationId: e.target.value })}
                            disabled={fetchingApps}
                        >
                            <option value="">{fetchingApps ? "Loading applications..." : "Select Application..."}</option>
                            {applications.map(app => (
                                <option key={app._id} value={app._id}>
                                    {app.programSnapshot?.universityName} - {app.programSnapshot?.programName} ({app.applicationNo})
                                </option>
                            ))}
                        </select>
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                        </div>
                    </div>
                    {applications.length === 0 && !fetchingApps && (
                        <p className="text-[11px] font-medium text-amber-600 bg-amber-50 p-2 rounded border border-amber-100">
                            Warning: This student has no active applications. Letter will be issued at profile level only.
                        </p>
                    )}
                </div>

                {/* Form Fields */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Reference Number <span className="text-red-500">*</span>
                        </label>
                        <div className="flex items-center gap-0 w-full">
                            {formData.refNoLabel && (
                                <div className="px-3 py-2 bg-gray-100 border border-gray-300 border-r-0 rounded-l-lg text-sm text-gray-500 font-bold whitespace-nowrap">
                                    {formData.refNoLabel}
                                </div>
                            )}
                            <div className="relative flex-1">
                                <Hash className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                                <input
                                    type="text"
                                    required
                                    placeholder="e.g. BIMI-101"
                                    className={`w-full pl-9 pr-3 py-2 border border-gray-300 ${formData.refNoLabel ? 'rounded-r-lg' : 'rounded-lg'} focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-bold`}
                                    value={formData.hexNo}
                                    onChange={(e) => setFormData({ ...formData, hexNo: e.target.value })}
                                />
                            </div>
                        </div>
                        <p className="text-[10px] text-gray-400 mt-1 italic">
                            Label and number are fetched from template and sequential logic.
                        </p>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Issue Date <span className="text-red-500">*</span></label>
                        <div className="relative">
                            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                            <input
                            type="date"
                            required
                            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                            value={formData.date}
                            onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                            />
                        </div>
                    </div>
                </div>

                {/* Action Options */}
                <div className="space-y-3 pt-2">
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
                      <div className="text-sm font-medium text-gray-900">Generate & Issue Document</div>
                      <div className="text-sm text-gray-500 mt-0.5">Save a formal admission letter to the student's documents.</div>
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
                          <div className="text-sm font-medium text-gray-900">Send via Email</div>
                          <div className="text-sm text-gray-500 mt-0.5">Automatically emails the generated PDF to the student's primary email.</div>
                      </div>
                  </label>
                </div>

                <div className="pt-4 border-t border-gray-200">
                    <button
                        type="submit"
                        disabled={loading || !template}
                        className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white px-6 py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
                    >
                        {loading ? <RefreshCw className="animate-spin" size={14} /> : <Check size={14} />}
                        <span>{loading ? 'Processing...' : 'Issue Document'}</span>
                    </button>
                    {!template && !fetchingData && (
                        <p className="text-sm font-medium text-red-500 mt-2">
                            Cannot issue: Admission Letter template is missing from settings.
                        </p>
                    )}
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default IssueAdmissionLetterPage;
