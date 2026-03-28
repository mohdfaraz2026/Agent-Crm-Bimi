import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FiArrowLeft, FiCalendar, FiCheckSquare, FiFilter, FiSearch, FiUsers } from 'react-icons/fi';
import { Check, RefreshCw, Search, Filter } from 'lucide-react';
import BimiEditor from '../../components/common/BimiEditor';
import PageHeader from '../../components/layout/PageHeader';
import eventService from '../../services/eventService';
import agentService from '../../services/agentService';
import { agentSourceService } from '../../services/agentSourceService';
import { useToast } from '../../components/ui/toast';

const toInputDateTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const PAGE_SIZE = 20;

const getFirstNonEmpty = (values = []) => {
  for (const value of values) {
    const normalized = String(value ?? '').trim();
    if (normalized) return normalized;
  }
  return '';
};

const buildDisplayPhone = (agent = {}) => {
  const rawPhone = getFirstNonEmpty([
    agent?.phone,
    agent?.phoneNumber,
    agent?.phone_number,
    agent?.mobile,
    agent?.alternatePhone,
  ]);
  const rawCountryCode = getFirstNonEmpty([
    agent?.countryCode,
    agent?.country_code,
    agent?.phoneCountryCode,
    agent?.phone_country_code,
    agent?.dialCode,
    agent?.dial_code,
    agent?.alternateCountryCode,
  ]);

  if (!rawPhone) return 'N/A';

  const phoneDigits = rawPhone.replace(/\D/g, '');
  const countryDigits = rawCountryCode.replace(/\D/g, '');

  if (!countryDigits) return rawPhone;

  if (phoneDigits.startsWith(countryDigits) && phoneDigits.length > countryDigits.length + 5) {
    return `+${countryDigits} ${phoneDigits.slice(countryDigits.length)}`;
  }

  return `+${countryDigits} ${rawPhone}`;
};

const CreateEvent = () => {
  const navigate = useNavigate();
  const { id: eventId } = useParams();
  const toast = useToast();
  const isEditMode = Boolean(eventId);

  // ── Form Data ─────────────────────────────────────────────
  const [formData, setFormData] = useState({
    title: '', description: '', scheduleDate: '', targetUrl: '', image: null,
  });
  const [submitting, setSubmitting] = useState(false);
  const [loadingEvent, setLoadingEvent] = useState(false);
  const [existingImageUrl, setExistingImageUrl] = useState('');

  // ── Tab ───────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState('agents');
  const [includeAgentStudents, setIncludeAgentStudents] = useState(false);

  // ── Agent selection ───────────────────────────────────────
  const [filterInputs, setFilterInputs] = useState({ search: '', source: '', country: '', state: '', city: '' });
  const [appliedFilters, setAppliedFilters] = useState({ search: '', source: '', country: '', state: '', city: '' });
  const [locations, setLocations] = useState({ countries: [], states: [], cities: [] });
  const [agentSources, setAgentSources] = useState([]);
  const [agents, setAgents] = useState([]);
  const [loadingAgents, setLoadingAgents] = useState(false);
  const [selectingAllFiltered, setSelectingAllFiltered] = useState(false);
  const [selectedAgentIds, setSelectedAgentIds] = useState([]);
  const [agentPagination, setAgentPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });

  // ── Student selection (infinite scroll) ──────────────────
  const [studentSearch, setStudentSearch] = useState('');
  const [appliedStudentSearch, setAppliedStudentSearch] = useState('');
  const [studentFilterInputs, setStudentFilterInputs] = useState({ country: '', state: '', city: '' });
  const [appliedStudentFilters, setAppliedStudentFilters] = useState({ country: '', state: '', city: '' });
  const [studentLocations, setStudentLocations] = useState({ countries: [], states: [], cities: [] });
  const [students, setStudents] = useState([]);           // accumulated list
  const [studentPage, setStudentPage] = useState(1);
  const [studentTotalPages, setStudentTotalPages] = useState(1);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const sentinelRef = useRef(null);   // bottom-of-list detector


  const selectedAgentSet = useMemo(() => new Set(selectedAgentIds), [selectedAgentIds]);
  const selectedStudentSet = useMemo(() => new Set(selectedStudentIds), [selectedStudentIds]);

  // ─────────────────────────────────────────────────────────
  // Fetch Agents (paginated, replaces list)
  // ─────────────────────────────────────────────────────────
  const fetchAgents = async (page = 1) => {
    try {
      setLoadingAgents(true);
      const res = await eventService.getEligibleAgents({
        page, limit: PAGE_SIZE,
        search: appliedFilters.search, source: appliedFilters.source, country: appliedFilters.country,
        state: appliedFilters.state, city: appliedFilters.city,
      });
      setAgents(res?.data || []);
      setAgentPagination((p) => ({
        ...p, page: res?.pagination?.page || page,
        total: res?.pagination?.total || 0,
        totalPages: res?.pagination?.totalPages || 0,
      }));
    } catch (err) { toast.error(err?.response?.data?.message || 'Failed to load agents'); }
    finally { setLoadingAgents(false); }
  };

  // ─────────────────────────────────────────────────────────
  // Fetch Students (appends to list for infinite scroll)
  // ─────────────────────────────────────────────────────────
  const fetchStudents = useCallback(async (page, reset = false) => {
    if (loadingStudents) return;
    try {
      setLoadingStudents(true);
      const res = await eventService.getEligibleStudents({
        page, limit: PAGE_SIZE,
        search: appliedStudentSearch,
        country: appliedStudentFilters.country,
        state: appliedStudentFilters.state,
        city: appliedStudentFilters.city,
        allStudents: true,
      });
      const newStudents = res?.data || [];
      setStudents((prev) => reset ? newStudents : [...prev, ...newStudents]);
      setStudentTotalPages(res?.pagination?.totalPages || 1);
      setStudentPage(res?.pagination?.page || page);
    } catch (err) { toast.error(err?.response?.data?.message || 'Failed to load students'); }
    finally { setLoadingStudents(false); }
  }, [appliedStudentSearch, appliedStudentFilters, loadingStudents]);

  // Reset + load page 1 when search/filters change or tab switches
  useEffect(() => {
    if (activeTab === 'students') {
      setStudents([]);
      setStudentPage(1);
      fetchStudents(1, true);
    }
  }, [appliedStudentSearch, appliedStudentFilters, activeTab]);

  // Load student locations (cascaded)
  useEffect(() => {
    if (activeTab !== 'students') return;
    (async () => {
      try {
        const res = await eventService.getStudentLocations({
          country: studentFilterInputs.country,
          state: studentFilterInputs.state,
        });
        if (res?.success) setStudentLocations(res.data || { countries: [], states: [], cities: [] });
      } catch { /* silent */ }
    })();
  }, [studentFilterInputs.country, studentFilterInputs.state, activeTab]);

  // When Agents tab is active, reload agent list on filter change
  useEffect(() => {
    if (activeTab === 'agents') fetchAgents(1);
  }, [appliedFilters, activeTab]);

  // ─────────────────────────────────────────────────────────
  // Infinite Scroll — IntersectionObserver on sentinel div
  // ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (activeTab !== 'students') return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingStudents && studentPage < studentTotalPages) {
          fetchStudents(studentPage + 1, false);
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [activeTab, loadingStudents, studentPage, studentTotalPages, fetchStudents]);

  // ─────────────────────────────────────────────────────────
  // Edit Mode — load existing event
  // ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isEditMode || !eventId) return;
    (async () => {
      try {
        setLoadingEvent(true);
        const res = await eventService.getEventById(eventId);
        const ev = res?.data;
        if (!ev) { toast.error('Event not found'); navigate('/events'); return; }
        setFormData({ title: ev.title || '', description: ev.description || '', scheduleDate: toInputDateTime(ev.scheduleDate), targetUrl: ev.targetUrl || '', image: null });
        setExistingImageUrl(ev.imageUrl || '');
        const hasAgents = Boolean(ev.includeAgents);
        const hasDirectStudents = (ev.studentIds || []).length > 0;
        setActiveTab(hasAgents ? 'agents' : hasDirectStudents ? 'students' : 'agents');
        setIncludeAgentStudents(Boolean(ev.includeStudents) && hasAgents);
        setSelectedAgentIds((ev.agentIds || []).map((a) => String(a?._id || a)).filter(Boolean));
        setSelectedStudentIds((ev.studentIds || []).map((s) => String(s?._id || s)).filter(Boolean));
      } catch (err) { toast.error(err?.response?.data?.message || 'Failed to load event'); navigate('/events'); }
      finally { setLoadingEvent(false); }
    })();
  }, [isEditMode, eventId]);

  // ─────────────────────────────────────────────────────────
  // Agent Sources for Source filter
  // ─────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const res = await agentSourceService.getAllAgentSources();
        if (res?.success) {
          setAgentSources(res.data || []);
        } else {
          setAgentSources([]);
        }
      } catch {
        setAgentSources([]);
      }
    })();
  }, []);

  // ─────────────────────────────────────────────────────────
  // Location dropdowns for Agent filters
  // ─────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const res = await agentService.getUniqueLocations({ source: filterInputs.source, country: filterInputs.country, state: filterInputs.state });
        if (res?.success) setLocations(res.data || { countries: [], states: [], cities: [] });
      } catch { /* silent */ }
    })();
  }, [filterInputs.source, filterInputs.country, filterInputs.state]);

  // ── Agent filter helpers ──────────────────────────────────
  const handleSourceChange = (v) => setFilterInputs((p) => ({ ...p, source: v, country: '', state: '', city: '' }));
  const handleCountryChange = (v) => setFilterInputs((p) => ({ ...p, country: v, state: '', city: '' }));
  const handleStateChange = (v) => setFilterInputs((p) => ({ ...p, state: v, city: '' }));

  // ── Student filter helpers ────────────────────────────────
  const handleStudentCountryChange = (v) => setStudentFilterInputs((p) => ({ ...p, country: v, state: '', city: '' }));
  const handleStudentStateChange = (v) => setStudentFilterInputs((p) => ({ ...p, state: v, city: '' }));
  const handleApplyStudentFilters = () => {
    setAppliedStudentFilters({ ...studentFilterInputs });
    setAppliedStudentSearch(studentSearch);
  };
  const handleResetStudentFilters = () => {
    const empty = { country: '', state: '', city: '' };
    setStudentFilterInputs(empty);
    setAppliedStudentFilters(empty);
    setStudentSearch('');
    setAppliedStudentSearch('');
  };

  // ── Agent row selection ───────────────────────────────────
  const toggleAgent = (id) => setSelectedAgentIds((p) => p.includes(id) ? p.filter((i) => i !== id) : [...p, id]);
  const isAgentPageAllSelected = agents.length > 0 && agents.every((a) => selectedAgentSet.has(a._id));
  const handleSelectAgentPage = () => {
    const ids = agents.map((a) => a._id);
    setSelectedAgentIds((p) => isAgentPageAllSelected ? p.filter((id) => !ids.includes(id)) : Array.from(new Set([...p, ...ids])));
  };
  const handleSelectAllFiltered = async () => {
    try {
      setSelectingAllFiltered(true);
      const res = await eventService.getFilteredAgentIds({ search: appliedFilters.search, source: appliedFilters.source, country: appliedFilters.country, state: appliedFilters.state, city: appliedFilters.city });
      const ids = (res?.data?.agentIds || []).map(String);
      setSelectedAgentIds(ids);
      toast.success(`Selected ${ids.length} agents`);
    } catch (err) { toast.error(err?.response?.data?.message || 'Failed to select all'); }
    finally { setSelectingAllFiltered(false); }
  };

  // ── Student row selection ─────────────────────────────────
  const toggleStudent = (id) => setSelectedStudentIds((p) => p.includes(id) ? p.filter((i) => i !== id) : [...p, id]);
  const isStudentLoadedSelected = students.length > 0 && students.every((s) => selectedStudentSet.has(s._id));
  const handleSelectStudentLoaded = () => {
    const ids = students.map((s) => s._id);
    setSelectedStudentIds((p) => isStudentLoadedSelected ? p.filter((id) => !ids.includes(id)) : Array.from(new Set([...p, ...ids])));
  };

  // ── Form Submit ───────────────────────────────────────────
  const handleSubmit = async (e) => {
    e.preventDefault();
    const isAgentTab = activeTab === 'agents';
    if (!formData.title.trim() || !formData.description.trim() || !formData.scheduleDate || !formData.targetUrl.trim()) {
      toast.error('All required fields must be filled'); return;
    }
    if (isAgentTab && !selectedAgentIds.length) { toast.error('Please select at least one agent'); return; }
    if (!isAgentTab && !selectedStudentIds.length) { toast.error('Please select at least one student'); return; }

    try {
      setSubmitting(true);
      const payload = new FormData();
      payload.append('title', formData.title.trim());
      payload.append('description', formData.description.trim());
      payload.append('scheduleDate', formData.scheduleDate);
      payload.append('targetUrl', formData.targetUrl.trim());
      payload.append('includeAgents', String(isAgentTab));
      payload.append('includeStudents', isAgentTab ? String(includeAgentStudents) : 'true');
      payload.append('agentIds', JSON.stringify(isAgentTab ? selectedAgentIds : []));
      payload.append('studentIds', JSON.stringify(!isAgentTab ? selectedStudentIds : []));
      if (formData.image) payload.append('image', formData.image);

      if (isEditMode) { await eventService.updateEvent(eventId, payload); toast.success('Event updated'); }
      else { await eventService.createEvent(payload); toast.success('Event published'); }
      navigate('/events');
    } catch (err) { toast.error(err?.response?.data?.message || `Failed to ${isEditMode ? 'update' : 'create'} event`); }
    finally { setSubmitting(false); }
  };

  // ─────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────
  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
      <PageHeader breadcrumbs={[
        { label: 'Dashboard', link: '/dashboard' },
        { label: 'Events', link: '/events' },
        { label: isEditMode ? 'Edit' : 'Create' },
      ]} />

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            {isEditMode ? 'Edit Webinar' : 'Create New Webinar'}
          </h1>
          <p className="text-sm text-slate-500 font-medium mt-1">
            {isEditMode ? 'Update the details for this webinar.' : 'Schedule and broadcast a new session to your network.'}
          </p>
        </div>
        <button onClick={() => navigate('/events')}
          className="inline-flex items-center gap-2 px-5 py-2.5 border border-slate-200 rounded-lg bg-white text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50 transition-all">
          <FiArrowLeft size={16} /> Back
        </button>
      </div>

      {loadingEvent ? (
        <div className="bg-white border border-slate-200 rounded-xl p-20 text-center">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-slate-500 font-medium">Loading event details...</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">

          {/* ── Event Details ── */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
              <FiCalendar className="text-blue-600" size={16} />
              <h2 className="text-xs font-black text-slate-700 uppercase tracking-widest">Webinar Details</h2>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase ml-1">Title <span className="text-red-500">*</span></label>
                  <input type="text" required value={formData.title} onChange={(e) => setFormData((p) => ({ ...p, title: e.target.value }))}
                    className="w-full border border-slate-200 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all placeholder:text-slate-400"
                    placeholder="e.g. Overseas Education Roadmap 2024" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase ml-1">Schedule Date & Time <span className="text-red-500">*</span></label>
                  <input type="datetime-local" required value={formData.scheduleDate} onChange={(e) => setFormData((p) => ({ ...p, scheduleDate: e.target.value }))}
                    className="w-full border border-slate-200 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all bg-white" />
                </div>
                <div className="md:col-span-2 space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase ml-1">Description <span className="text-red-500">*</span></label>
                  <BimiEditor
                    value={formData.description}
                    onChange={(html) => setFormData((p) => ({ ...p, description: html }))}
                    placeholder="Summarize what will be covered in this webinar..."
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase ml-1">Webinar URL <span className="text-red-500">*</span></label>
                  <input type="url" required value={formData.targetUrl} onChange={(e) => setFormData((p) => ({ ...p, targetUrl: e.target.value }))}
                    className="w-full border border-slate-200 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all placeholder:text-slate-400"
                    placeholder="https://zoom.us/j/..." />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase ml-1">Cover Image</label>
                  <input type="file" accept="image/*" onChange={(e) => setFormData((p) => ({ ...p, image: e.target.files?.[0] || null }))}
                    className="w-full border border-slate-200 rounded-lg px-4 py-2 text-sm outline-none file:mr-4 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100" />
                  {isEditMode && existingImageUrl && !formData.image && (
                    <p className="text-[11px] text-slate-400 ml-1">Current image is active. Upload to replace.</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* ── Target Audience Card — Tabs ── */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">

            {/* Card header with tab switcher */}
            <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <FiUsers className="text-blue-600" size={16} />
                <h2 className="text-xs font-black text-slate-700 uppercase tracking-widest">Target Audience</h2>
              </div>
              {/* Tabs — same style as MyEvents */}
              <div className="flex p-1 bg-slate-200/50 rounded-xl w-full sm:w-fit">
                {[
                  { id: 'agents', label: `Agents${selectedAgentIds.length ? ` (${selectedAgentIds.length})` : ''}` },
                  { id: 'students', label: `Students${selectedStudentIds.length ? ` (${selectedStudentIds.length})` : ''}` },
                ].map((tab) => (
                  <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)}
                    className={`flex-1 sm:flex-none px-6 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === tab.id ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>



            <div className="p-6">

              {/* ══════════════ AGENTS TAB ══════════════ */}
              {activeTab === 'agents' && (
                <>
                  {/* ── Agent Filter Card (matches AgentList.jsx) ── */}
                  <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm mb-5 flex flex-col gap-4">
                    <div className="flex items-center gap-2">
                      <Filter size={18} className="text-blue-600" />
                      <h2 className="text-lg font-semibold text-gray-900">Advanced Filters</h2>
                    </div>

                    {/* Location grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 p-3 bg-gray-50/50 rounded-lg border border-gray-100/50">
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">Source</label>
                        <select value={filterInputs.source} onChange={(e) => handleSourceChange(e.target.value)}
                          className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700">
                          <option value="">All Sources</option>
                          {agentSources.map((source) => (
                            <option key={source._id} value={source._id}>{source.name}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">Country</label>
                        <select value={filterInputs.country} onChange={(e) => handleCountryChange(e.target.value)}
                          className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700">
                          <option value="">All Countries</option>
                          {locations.countries.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">State</label>
                        <select value={filterInputs.state} onChange={(e) => handleStateChange(e.target.value)}
                          disabled={!filterInputs.country}
                          className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed">
                          <option value="">All States</option>
                          {locations.states.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">City</label>
                        <select value={filterInputs.city} onChange={(e) => setFilterInputs((p) => ({ ...p, city: e.target.value }))}
                          disabled={!filterInputs.state}
                          className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed">
                          <option value="">All Cities</option>
                          {locations.cities.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                    </div>

                    {/* Full-width search bar */}
                    <div className="relative group">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <Search className="h-5 w-5 text-gray-400 group-focus-within:text-blue-500 transition-colors" />
                      </div>
                      <input type="text"
                        placeholder="Search agents by name, email, company or unique ID..."
                        value={filterInputs.search}
                        onChange={(e) => setFilterInputs((p) => ({ ...p, search: e.target.value }))}
                        onKeyDown={(e) => e.key === 'Enter' && setAppliedFilters({ ...filterInputs })}
                        className="block w-full pl-11 pr-32 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all shadow-sm"
                      />
                      <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
                        <span className="text-[10px] font-bold text-gray-400 border border-gray-200 px-1.5 py-0.5 rounded-lg uppercase tracking-tight bg-white">
                          {Boolean(filterInputs.source || filterInputs.country || filterInputs.state || filterInputs.city) ? 'Scoped Search' : 'Global Search'}
                        </span>
                      </div>
                    </div>

                    {/* Buttons */}
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-wrap gap-3">
                        <button type="button" onClick={() => setAppliedFilters({ ...filterInputs })}
                          className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all text-sm shadow-md shadow-blue-100 cursor-pointer flex items-center gap-2">
                          <Check size={16} /> Apply Filters
                        </button>
                        <button type="button" onClick={() => { const e = { search: '', source: '', country: '', state: '', city: '' }; setFilterInputs(e); setAppliedFilters(e); }}
                          className="px-6 py-2.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-bold rounded-xl transition-all text-sm shadow-sm cursor-pointer flex items-center gap-2">
                          <RefreshCw size={16} /> Reset Filters
                        </button>
                      </div>
                      <div className="p-3 bg-blue-50 rounded-xl border border-blue-100 flex items-start text-blue-700 text-xs font-medium">
                        <Search size={14} className="mr-2 mt-0.5 shrink-0" />
                        <span>
                          {Boolean(filterInputs.source || filterInputs.country || filterInputs.state || filterInputs.city)
                            ? 'Search results will be restricted to the selected Source and location filters.'
                            : 'Since no source or location filters are selected, searching will run across all approved agents globally.'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Also include their students */}
                  <label className="flex items-center gap-2.5 cursor-pointer bg-white border border-gray-200 rounded-xl px-4 py-3 mb-4 shadow-sm w-full sm:w-fit">
                    <input type="checkbox" checked={includeAgentStudents} onChange={(e) => setIncludeAgentStudents(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" />
                    <span className="text-sm font-bold text-slate-700">Also include their students</span>
                    {includeAgentStudents && <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-full text-[9px] font-black uppercase">Active</span>}
                  </label>

                  {/* Selection action bar */}
                  <div className="flex flex-wrap items-center gap-2 mb-4 pb-4 border-b border-slate-100">
                    <button type="button" onClick={handleSelectAgentPage} disabled={!agents.length}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-bold transition-all disabled:opacity-50">
                      <FiCheckSquare size={14} className={isAgentPageAllSelected ? 'text-blue-600' : 'text-slate-400'} />
                      {isAgentPageAllSelected ? 'Deselect Page' : 'Select Page'}
                    </button>
                    {selectedAgentIds.length > 0 && (
                      <>
                        <span className="text-xs font-bold text-blue-600 bg-blue-50 border border-blue-100 px-3 py-1.5 rounded-lg">{selectedAgentIds.length} selected</span>
                        <button type="button" onClick={() => setSelectedAgentIds([])} className="px-4 py-2 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 text-red-500 text-sm font-bold">Clear</button>
                      </>
                    )}
                  </div>

                  {/* Agent Table */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden mb-4">
                    {loadingAgents ? (
                      <div className="py-12 text-center"><div className="w-7 h-7 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" /><p className="text-slate-400 text-sm">Loading agents...</p></div>
                    ) : agents.length === 0 ? (
                      <div className="py-12 text-center"><FiUsers className="text-slate-200 mx-auto mb-3" size={36} /><p className="text-slate-400 text-sm">No agents found.</p></div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-100">
                          <thead className="bg-slate-50">
                            <tr>
                              <th className="px-5 py-3.5 w-12" />
                              <th className="px-5 py-3.5 text-left text-[11px] font-black text-slate-500 uppercase tracking-widest">Agent</th>
                              <th className="px-5 py-3.5 text-left text-[11px] font-black text-slate-500 uppercase tracking-widest">Contact</th>
                              <th className="px-5 py-3.5 text-left text-[11px] font-black text-slate-500 uppercase tracking-widest">Company</th>
                              <th className="px-5 py-3.5 text-left text-[11px] font-black text-slate-500 uppercase tracking-widest">Location</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 bg-white">
                            {agents.map((agent) => (
                              <tr key={agent._id} onClick={() => toggleAgent(agent._id)} className={`cursor-pointer hover:bg-slate-50 transition-colors ${selectedAgentSet.has(agent._id) ? 'bg-blue-50/50' : ''}`}>
                                <td className="px-5 py-3.5 text-center" onClick={(e) => e.stopPropagation()}>
                                  <input type="checkbox" checked={selectedAgentSet.has(agent._id)} onChange={() => toggleAgent(agent._id)} className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
                                </td>
                                <td className="px-5 py-3.5">
                                  <div className="font-bold text-slate-900 text-sm">{`${agent.firstName || ''} ${agent.lastName || ''}`.trim() || '—'}</div>
                                  <div className="text-xs text-slate-400">{agent.uniqueId || '—'}</div>
                                </td>
                                <td className="px-5 py-3.5">
                                  <div className="text-sm text-slate-700">{agent.email || 'N/A'}</div>
                                  <div className="text-xs text-slate-500">{buildDisplayPhone(agent)}</div>
                                </td>
                                <td className="px-5 py-3.5 text-sm text-slate-700">{agent.companyName || '—'}</td>
                                <td className="px-5 py-3.5 text-[13px] text-slate-500">{[agent.city, agent.country].filter(Boolean).join(', ') || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {agentPagination.totalPages > 1 && (
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-400">Page {agentPagination.page} / {agentPagination.totalPages}</span>
                      <div className="flex gap-2">
                        <button type="button" disabled={agentPagination.page <= 1} onClick={() => fetchAgents(agentPagination.page - 1)} className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-bold bg-white disabled:opacity-30 hover:bg-slate-50">Prev</button>
                        <button type="button" disabled={agentPagination.page >= agentPagination.totalPages} onClick={() => fetchAgents(agentPagination.page + 1)} className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-bold bg-white disabled:opacity-30 hover:bg-slate-50">Next</button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* ══════════════ STUDENTS TAB ══════════════ */}
              {activeTab === 'students' && (
                <>
                  {/* ── Student Filter Card (matches AgentList.jsx) ── */}
                  <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm mb-5 flex flex-col gap-4">
                    <div className="flex items-center gap-2">
                      <Filter size={18} className="text-blue-600" />
                      <h2 className="text-lg font-semibold text-gray-900">Advanced Filters</h2>
                    </div>

                    {/* Location grid */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-3 bg-gray-50/50 rounded-lg border border-gray-100/50">
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">Country</label>
                        <select value={studentFilterInputs.country} onChange={(e) => handleStudentCountryChange(e.target.value)}
                          className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700">
                          <option value="">All Countries</option>
                          {studentLocations.countries.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">State</label>
                        <select value={studentFilterInputs.state} onChange={(e) => handleStudentStateChange(e.target.value)}
                          disabled={!studentFilterInputs.country}
                          className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed">
                          <option value="">All States</option>
                          {studentLocations.states.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">City</label>
                        <select value={studentFilterInputs.city} onChange={(e) => setStudentFilterInputs((p) => ({ ...p, city: e.target.value }))}
                          disabled={!studentFilterInputs.state}
                          className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed">
                          <option value="">All Cities</option>
                          {studentLocations.cities.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                    </div>

                    {/* Full-width search bar */}
                    <div className="relative group">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <Search className="h-5 w-5 text-gray-400 group-focus-within:text-blue-500 transition-colors" />
                      </div>
                      <input type="text"
                        placeholder="Search students by name, email or unique ID..."
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleApplyStudentFilters()}
                        className="block w-full pl-11 pr-32 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all shadow-sm"
                      />
                      <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
                        <span className="text-[10px] font-bold text-gray-400 border border-gray-200 px-1.5 py-0.5 rounded-lg uppercase tracking-tight bg-white">
                          {Boolean(studentFilterInputs.country || studentFilterInputs.state || studentFilterInputs.city) ? 'Scoped Search' : 'Global Search'}
                        </span>
                      </div>
                    </div>

                    {/* Buttons */}
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-wrap gap-3">
                        <button type="button" onClick={handleApplyStudentFilters}
                          className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all text-sm shadow-md shadow-blue-100 cursor-pointer flex items-center gap-2">
                          <Check size={16} /> Apply Filters
                        </button>
                        <button type="button" onClick={handleResetStudentFilters}
                          className="px-6 py-2.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-bold rounded-xl transition-all text-sm shadow-sm cursor-pointer flex items-center gap-2">
                          <RefreshCw size={16} /> Reset Filters
                        </button>
                      </div>
                      <div className="p-3 bg-blue-50 rounded-xl border border-blue-100 flex items-start text-blue-700 text-xs font-medium">
                        <Search size={14} className="mr-2 mt-0.5 shrink-0" />
                        <span>
                          {Boolean(studentFilterInputs.country || studentFilterInputs.state || studentFilterInputs.city)
                            ? 'Search results will be restricted to the selected Country, State, and City.'
                            : 'Since no location filters are selected, searching will run across all students globally.'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Selection action bar */}
                  <div className="flex flex-wrap items-center gap-2 mb-4 pb-4 border-b border-slate-100">
                    <button type="button" onClick={handleSelectStudentLoaded} disabled={!students.length}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-bold transition-all disabled:opacity-50">
                      <FiCheckSquare size={14} className={isStudentLoadedSelected ? 'text-emerald-600' : 'text-slate-400'} />
                      {isStudentLoadedSelected ? 'Deselect Loaded' : 'Select Loaded'}
                    </button>
                    {selectedStudentIds.length > 0 && (
                      <>
                        <span className="text-xs font-bold text-emerald-600 bg-emerald-50 border border-emerald-100 px-3 py-1.5 rounded-lg">{selectedStudentIds.length} selected</span>
                        <button type="button" onClick={() => setSelectedStudentIds([])} className="px-4 py-2 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 text-red-500 text-sm font-bold">Clear All</button>
                      </>
                    )}
                  </div>

                  {/* Infinite-scroll Student List */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    {students.length === 0 && !loadingStudents ? (
                      <div className="py-12 text-center"><FiUsers className="text-slate-200 mx-auto mb-3" size={36} /><p className="text-slate-400 text-sm">No students found.</p></div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-100">
                          <thead className="bg-slate-50 sticky top-0 z-10">
                            <tr>
                              <th className="px-5 py-3.5 w-12" />
                              <th className="px-5 py-3.5 text-left text-[10px] font-black text-slate-500 uppercase tracking-widest">Student</th>
                              <th className="px-5 py-3.5 text-left text-[10px] font-black text-slate-500 uppercase tracking-widest">Email</th>
                              <th className="px-5 py-3.5 text-left text-[10px] font-black text-slate-500 uppercase tracking-widest">Country</th>
                              <th className="px-5 py-3.5 text-left text-[10px] font-black text-slate-500 uppercase tracking-widest">Added By</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 bg-white">
                            {students.map((student) => (
                              <tr key={student._id} onClick={() => toggleStudent(student._id)}
                                className={`cursor-pointer hover:bg-slate-50 transition-colors ${selectedStudentSet.has(student._id) ? 'bg-emerald-50/50' : ''}`}>
                                <td className="px-5 py-3.5 text-center" onClick={(e) => e.stopPropagation()}>
                                  <input type="checkbox" checked={selectedStudentSet.has(student._id)} onChange={() => toggleStudent(student._id)}
                                    className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" />
                                </td>
                                <td className="px-5 py-3.5">
                                  <div className="font-bold text-slate-900 text-sm">{`${student.firstName || ''} ${student.lastName || ''}`.trim() || '—'}</div>
                                  <div className="text-[11px] text-slate-400">{student.uniqueId}</div>
                                </td>
                                <td className="px-5 py-3.5 text-sm text-slate-600">{student.email || '—'}</td>
                                <td className="px-5 py-3.5 text-xs text-slate-500">{[student.city, student.country].filter(Boolean).join(', ') || '—'}</td>
                                <td className="px-5 py-3.5">
                                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                                    student.addedByRole === 'SUPER_ADMIN' ? 'bg-purple-100 text-purple-700' :
                                    student.addedByRole === 'ADMIN' ? 'bg-blue-100 text-blue-700' :
                                    'bg-slate-100 text-slate-600'
                                  }`}>{student.addedByRole || 'Agent'}</span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>

                        {/* Infinite scroll sentinel */}
                        <div ref={sentinelRef} className="py-4 text-center">
                          {loadingStudents && (
                            <div className="flex items-center justify-center gap-2 text-slate-400 text-sm">
                              <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                              Loading more students...
                            </div>
                          )}
                          {!loadingStudents && studentPage >= studentTotalPages && students.length > 0 && (
                            <span className="text-[11px] text-slate-300 font-medium">All {students.length} students loaded</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* ── Submit ── */}
          <div className="flex justify-end">
            <button type="submit" disabled={submitting}
              className="w-full sm:w-auto px-10 py-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold transition-all shadow-md active:scale-95 disabled:opacity-60">
              {submitting ? (isEditMode ? 'Updating...' : 'Publishing...') : (isEditMode ? 'Update Webinar' : 'Publish Webinar')}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export default CreateEvent;
