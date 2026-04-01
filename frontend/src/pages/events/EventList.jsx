import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FiCalendar, FiEdit2, FiExternalLink, FiPlus, FiRefreshCw, FiSearch, FiTrash2, FiUsers } from 'react-icons/fi';
import { Check, RefreshCw, RotateCcw, Search, Filter } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import eventService from '../../services/eventService';
import agentService from '../../services/agentService';
import { agentSourceService } from '../../services/agentSourceService';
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

const EventList = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const isTrashView = location.pathname.includes('/events/trash');

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 });

  const [filterInputs, setFilterInputs] = useState({ search: '', source: '', country: '', state: '', city: '' });
  const [appliedFilters, setAppliedFilters] = useState({ search: '', source: '', country: '', state: '', city: '' });
  const [locations, setLocations] = useState({ countries: [], states: [], cities: [] });
  const [agentSources, setAgentSources] = useState([]);
  const [timeStatus, setTimeStatus] = useState('upcoming');
  const [deleteId, setDeleteId] = useState(null);
  const [deleteTitle, setDeleteTitle] = useState('');
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [restoreId, setRestoreId] = useState(null);
  const [restoreTitle, setRestoreTitle] = useState('');
  const [isRestoreDialogOpen, setIsRestoreDialogOpen] = useState(false);
  const [permanentDeleteId, setPermanentDeleteId] = useState(null);
  const [permanentDeleteTitle, setPermanentDeleteTitle] = useState('');
  const [isPermanentDeleteDialogOpen, setIsPermanentDeleteDialogOpen] = useState(false);

  const fetchEvents = async (page = 1) => {
    try {
      setLoading(true);
      const payload = {
        page,
        limit: pagination.limit,
        search: appliedFilters.search,
        source: appliedFilters.source,
        country: appliedFilters.country,
        state: appliedFilters.state,
        city: appliedFilters.city,
        timeStatus,
      };
      const res = isTrashView
        ? await eventService.getTrashEvents(payload)
        : await eventService.getAdminEvents(payload);

      setEvents(res?.data || []);
      setPagination((prev) => ({
        ...prev,
        page: res?.pagination?.page || page,
        total: res?.pagination?.total || 0,
        totalPages: res?.pagination?.totalPages || 0,
      }));
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to load events');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents(1);
  }, [appliedFilters, timeStatus, isTrashView]);

  useEffect(() => {
    const fetchAgentSources = async () => {
      try {
        const res = await agentSourceService.getAllAgentSources();
        if (res?.success) {
          setAgentSources(res.data || []);
        } else {
          setAgentSources([]);
        }
      } catch (error) {
        console.error('Failed to fetch agent sources', error);
        setAgentSources([]);
      }
    };

    fetchAgentSources();
  }, []);

  useEffect(() => {
    const fetchLocations = async () => {
      try {
        const res = await agentService.getUniqueLocations({
          source: filterInputs.source,
          country: filterInputs.country,
          state: filterInputs.state,
        });

        if (res?.success) {
          setLocations(res.data || { countries: [], states: [], cities: [] });
        }
      } catch (error) {
        console.error('Failed to fetch locations', error);
      }
    };

    fetchLocations();
  }, [filterInputs.source, filterInputs.country, filterInputs.state]);

  const handleSourceChange = (value) => {
    setFilterInputs((prev) => ({ ...prev, source: value, country: '', state: '', city: '' }));
  };

  const handleCountryChange = (value) => {
    setFilterInputs((prev) => ({ ...prev, country: value, state: '', city: '' }));
  };

  const handleStateChange = (value) => {
    setFilterInputs((prev) => ({ ...prev, state: value, city: '' }));
  };

  const handleApplyFilters = () => {
    setAppliedFilters({ ...filterInputs });
  };

  const handleResetFilters = () => {
    const empty = { search: '', source: '', country: '', state: '', city: '' };
    setFilterInputs(empty);
    setAppliedFilters(empty);
  };

  const formatDateTime = (dateValue) => {
    if (!dateValue) return 'N/A';
    const parsed = new Date(dateValue);
    if (Number.isNaN(parsed.getTime())) return 'N/A';
    return parsed.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleDeleteEvent = async () => {
    if (!deleteId) return;

    try {
      await eventService.deleteEvent(deleteId);
      toast.success('Event deleted successfully');
      setIsDeleteDialogOpen(false);
      setDeleteId(null);
      fetchEvents(1);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to delete event');
    }
  };

  const handleRestoreEvent = async () => {
    if (!restoreId) return;

    try {
      await eventService.restoreEvent(restoreId);
      toast.success('Event restored successfully');
      setIsRestoreDialogOpen(false);
      setRestoreId(null);
      setRestoreTitle('');
      fetchEvents(1);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to restore event');
    }
  };

  const handlePermanentDeleteEvent = async () => {
    if (!permanentDeleteId) return;

    try {
      await eventService.permanentlyDeleteEvent(permanentDeleteId);
      toast.success('Event permanently deleted successfully');
      setIsPermanentDeleteDialogOpen(false);
      setPermanentDeleteId(null);
      setPermanentDeleteTitle('');
      fetchEvents(1);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to permanently delete event');
    }
  };

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Event Management', link: '/events' },
          ...(isTrashView ? [{ label: 'Trash' }] : []),
        ]}
      />

      {/* Header Section */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 sm:gap-6 mb-6 sm:mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            {isTrashView ? 'Event Trash' : 'Event Management'}
          </h1>
          <p className="text-slate-500 font-medium mt-1">
            {isTrashView
              ? 'Restore or permanently delete removed events.'
              : 'Create and manage webinars for agents and students.'}
          </p>
        </div>

        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-4 w-full xl:w-auto">
          {/* Tabs */}
          <div className="flex p-1 bg-slate-200/50 rounded-xl w-full lg:w-fit overflow-x-auto no-scrollbar">
            {[
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'past', label: 'History' }
            ].map((tab) => (
              <button key={tab.id} onClick={() => setTimeStatus(tab.id)}
                className={`shrink-0 flex-1 lg:flex-none px-4 sm:px-6 py-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                  timeStatus === tab.id ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}>
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            {!isTrashView && (
              <button onClick={() => navigate('/events/create')}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all shadow-lg shadow-blue-500/20 active:scale-95">
                <FiPlus size={18} /> Create New Event
              </button>
            )}
            <button onClick={() => fetchEvents(pagination.page)}
              className="p-3 border border-slate-200 rounded-xl bg-white hover:bg-slate-50 transition-colors text-slate-600 shadow-sm" title="Refresh List">
              <FiRefreshCw size={20} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </div>

      {/* ── Filter Card (matches AgentList.jsx) ── */}
      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm mb-8 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Filter size={18} className="text-blue-600" />
          <h2 className="text-lg font-semibold text-gray-900">Advanced Filters</h2>
        </div>

        {/* Location grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 p-3 bg-gray-50/50 rounded-lg border border-gray-100/50">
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
            placeholder="Search events by title or description..."
            value={filterInputs.search}
            onChange={(e) => setFilterInputs((p) => ({ ...p, search: e.target.value }))}
            onKeyDown={(e) => e.key === 'Enter' && handleApplyFilters()}
            className="block w-full pl-11 pr-4 sm:pr-32 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all shadow-sm"
          />
          <div className="absolute inset-y-0 right-0 pr-4 items-center pointer-events-none hidden sm:flex">
            <span className="text-[10px] font-bold text-gray-400 border border-gray-200 px-1.5 py-0.5 rounded-lg uppercase tracking-tight bg-white">
              {(filterInputs.source || filterInputs.country || filterInputs.state || filterInputs.city) ? 'Scoped Search' : 'Global Search'}
            </span>
          </div>
        </div>

        {/* Buttons */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
            <button type="button" onClick={handleApplyFilters}
              className="w-full sm:w-auto px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all text-sm shadow-md shadow-blue-100 cursor-pointer flex items-center justify-center gap-2">
              <Check size={16} /> Apply Filters
            </button>
            <button type="button" onClick={handleResetFilters}
              className="w-full sm:w-auto px-6 py-2.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-bold rounded-xl transition-all text-sm shadow-sm cursor-pointer flex items-center justify-center gap-2">
              <RefreshCw size={16} /> Reset Filters
            </button>
          </div>
          <div className="p-3 bg-blue-50 rounded-xl border border-blue-100 flex items-start text-blue-700 text-xs font-medium">
            <Search size={14} className="mr-2 mt-0.5 shrink-0" />
            <span>
              {(filterInputs.source || filterInputs.country || filterInputs.state || filterInputs.city)
                ? 'Search results will be restricted to the selected Source and location filters.'
                : 'Since no source or location filters are selected, searching will run across all events globally.'}
            </span>
          </div>
        </div>
      </div>

      {/* Events Table Section */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/30">
          <span className="text-sm font-bold text-slate-600 uppercase tracking-widest">
            Total Results: <span className="text-blue-600 ml-1">{pagination.total}</span>
          </span>
        </div>

        {loading ? (
          <div className="py-20 text-center">
             <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
             <p className="text-slate-500 font-medium">Loading events...</p>
          </div>
        ) : events.length === 0 ? (
          <div className="py-20 text-center">
            <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <FiCalendar className="text-slate-300" size={40} />
            </div>
            <h3 className="text-xl font-bold text-slate-900">No events found</h3>
            <p className="text-slate-500 mt-2">
              {isTrashView ? 'No deleted events found for the current filters.' : 'Try adjusting your filters or search keywords.'}
            </p>
          </div>
        ) : (
          <>
          <div className="md:hidden p-4 space-y-3">
            {events.map((event) => {
              const isPastEvent = new Date(event.scheduleDate) < new Date();

              return (
                <div key={event._id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{event.title}</div>
                      <div className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                        {event.description?.replace(/<[^>]*>?/gm, '') || ''}
                      </div>
                    </div>
                    {event.targetUrl && (
                      <a
                        href={event.targetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700 mt-0.5"
                      >
                        Link <FiExternalLink size={10} />
                      </a>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {event.includeAgents && (
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-600 text-[10px] font-black uppercase tracking-wider border border-blue-100">
                          Agents
                        </span>
                      )}
                      {event.includeStudents && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-600 text-[10px] font-black uppercase tracking-wider border border-emerald-100">
                          Students
                        </span>
                      )}
                    </div>
                    {isPastEvent && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-black tracking-wider bg-red-50 text-red-600 uppercase border border-red-100">
                        Ended
                      </span>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2 text-xs">
                    <div className="bg-slate-50 rounded-lg p-2.5">
                      <div className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Schedule</div>
                      <div className="mt-1 text-slate-700 font-semibold leading-tight">{formatDateTime(event.scheduleDate)}</div>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-2.5">
                      <div className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Assigned Agents</div>
                      <div className="mt-1 text-slate-700 font-semibold">{event.assignedAgentCount || 0}</div>
                    </div>
                  </div>

                  <div className="mt-2 text-[11px] text-slate-500 font-medium">
                    By <span className="font-bold text-slate-700">{event.createdBy?.name || 'N/A'}</span> ({event.createdBy?.role || 'SYSTEM'})
                  </div>

                  <div className="mt-3 flex gap-2">
                    {isTrashView ? (
                      <>
                        <button
                          onClick={() => {
                            setRestoreId(event._id);
                            setRestoreTitle(event.title);
                            setIsRestoreDialogOpen(true);
                          }}
                          className="flex-1 p-2.5 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white transition-all shadow-sm text-sm font-bold inline-flex items-center justify-center gap-2"
                          title="Restore Event"
                        >
                          <RotateCcw size={16} /> Restore
                        </button>
                        <button
                          onClick={() => {
                            setPermanentDeleteId(event._id);
                            setPermanentDeleteTitle(event.title);
                            setIsPermanentDeleteDialogOpen(true);
                          }}
                          className="flex-1 p-2.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-600 hover:text-white transition-all shadow-sm text-sm font-bold"
                          title="Delete Permanently"
                        >
                          Delete
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => navigate(`/events/${event._id}/edit`)}
                          className="flex-1 p-2.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white transition-all shadow-sm text-sm font-bold"
                          title="Edit Event"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => {
                            setDeleteId(event._id);
                            setDeleteTitle(event.title);
                            setIsDeleteDialogOpen(true);
                          }}
                          className="flex-1 p-2.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-600 hover:text-white transition-all shadow-sm text-sm font-bold"
                          title="Delete Event"
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="min-w-300 w-full divide-y divide-slate-100">
              <thead className="bg-slate-50/50">
                <tr>
                  <th className="px-4 sm:px-6 py-4 text-left text-xs font-black text-slate-500 uppercase tracking-widest">Event Info</th>
                  <th className="px-4 sm:px-6 py-4 text-left text-xs font-black text-slate-500 uppercase tracking-widest">Schedule</th>
                  <th className="px-4 sm:px-6 py-4 text-left text-xs font-black text-slate-500 uppercase tracking-widest">Audience</th>
                  <th className="px-4 sm:px-6 py-4 text-left text-xs font-black text-slate-500 uppercase tracking-widest">Assigned Agents</th>
                  <th className="px-4 sm:px-6 py-4 text-left text-xs font-black text-slate-500 uppercase tracking-widest">Author</th>
                  <th className="px-4 sm:px-6 py-4 text-right text-xs font-black text-slate-500 uppercase tracking-widest">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {events.map((event) => (
                  <tr key={event._id} className="hover:bg-slate-50/50 transition-colors group">
                    <td className="px-4 sm:px-6 py-4 max-w-xs">
                      <div className="font-bold text-slate-900 line-clamp-1">{event.title}</div>
                      <div className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                        {event.description?.replace(/<[^>]*>?/gm, '') || ''}
                      </div>
                      {event.targetUrl && (
                        <a
                          href={event.targetUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700 mt-2 transition-colors"
                        >
                          External Link <FiExternalLink size={10} />
                        </a>
                      )}
                    </td>
                    <td className="px-4 sm:px-6 py-4">
                      {new Date(event.scheduleDate) < new Date() ? (
                        <div className="flex flex-col items-start gap-1">
                          <span className="px-2 py-0.5 rounded text-[10px] font-black tracking-wider bg-red-50 text-red-600 uppercase border border-red-100">
                            Ended
                          </span>
                          <span className="text-sm font-bold text-red-600 leading-tight">
                            {formatDateTime(event.scheduleDate).split(',')[0]}
                          </span>
                          <span className="text-xs text-red-500 font-medium">
                            {formatDateTime(event.scheduleDate).split(',')[1]}
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col justify-center h-full gap-0.5">
                          <span className="text-sm font-bold text-slate-700 leading-tight">
                            {formatDateTime(event.scheduleDate).split(',')[0]}
                          </span>
                          <span className="text-xs text-slate-500 font-medium">
                            {formatDateTime(event.scheduleDate).split(',')[1]}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 sm:px-6 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        {event.includeAgents && (
                          <span className="px-2.5 py-1 rounded-md bg-blue-50 text-blue-600 text-[10px] font-black uppercase tracking-wider border border-blue-100">
                            Agents
                          </span>
                        )}
                        {event.includeStudents && (
                          <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-600 text-[10px] font-black uppercase tracking-wider border border-emerald-100">
                            Students
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 sm:px-6 py-4">
                      <div className="flex items-center gap-2">
                         <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center">
                            <FiUsers className="text-slate-500" size={14} />
                         </div>
                         <span className="text-sm font-bold text-slate-700">{event.assignedAgentCount || 0}</span>
                      </div>
                    </td>
                    <td className="px-4 sm:px-6 py-4">
                      <div className="flex flex-col">
                        <span className="text-sm font-bold text-slate-800">{event.createdBy?.name || 'N/A'}</span>
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                          {event.createdBy?.role || 'SYSTEM'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 sm:px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {isTrashView ? (
                          <>
                            <button
                              onClick={() => {
                                setRestoreId(event._id);
                                setRestoreTitle(event.title);
                                setIsRestoreDialogOpen(true);
                              }}
                              className="p-2 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white transition-all shadow-sm"
                              title="Restore Event"
                            >
                              <RotateCcw size={14} />
                            </button>
                            <button
                              onClick={() => {
                                setPermanentDeleteId(event._id);
                                setPermanentDeleteTitle(event.title);
                                setIsPermanentDeleteDialogOpen(true);
                              }}
                              className="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-600 hover:text-white transition-all shadow-sm"
                              title="Delete Permanently"
                            >
                              <FiTrash2 size={14} />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => navigate(`/events/${event._id}/edit`)}
                              className="p-2 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white transition-all shadow-sm"
                              title="Edit Event"
                            >
                              <FiEdit2 size={14} />
                            </button>
                            <button
                              onClick={() => {
                                setDeleteId(event._id);
                                setDeleteTitle(event.title);
                                setIsDeleteDialogOpen(true);
                              }}
                              className="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-600 hover:text-white transition-all shadow-sm"
                              title="Delete Event"
                            >
                              <FiTrash2 size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}

        {pagination.totalPages > 1 && (
          <div className="px-4 sm:px-6 py-4 sm:py-6 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/30">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <div className="w-full sm:w-auto flex items-center gap-2">
              <button
                disabled={pagination.page <= 1}
                onClick={() => fetchEvents(pagination.page - 1)}
                className="flex-1 sm:flex-none px-3 sm:px-4 py-2 border border-slate-200 rounded-xl text-sm font-bold bg-white hover:bg-slate-50 disabled:opacity-30 transition-all shadow-sm"
              >
                Previous
              </button>
              <div className="hidden sm:flex items-center gap-1 overflow-x-auto no-scrollbar">
                {[...Array(pagination.totalPages)].map((_, i) => (
                  <button
                    key={i}
                    onClick={() => fetchEvents(i + 1)}
                    className={`shrink-0 w-10 h-10 rounded-xl text-sm font-bold transition-all ${
                      pagination.page === i + 1
                        ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20'
                        : 'bg-white text-slate-600 border border-slate-200 hover:border-blue-400'
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
              <button
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => fetchEvents(pagination.page + 1)}
                className="flex-1 sm:flex-none px-3 sm:px-4 py-2 border border-slate-200 rounded-xl text-sm font-bold bg-white hover:bg-slate-50 disabled:opacity-30 transition-all shadow-sm"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-lg bg-white border rounded-2xl shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-black text-slate-900">Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-500 font-medium">
              This will permanently delete the event "<span className="font-bold text-slate-700">{deleteTitle}</span>". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 flex-col-reverse sm:flex-row">
            <AlertDialogCancel className="rounded-xl font-bold border-slate-200 hover:bg-slate-50">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteEvent}
              className="bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold border-none"
            >
              Delete Event
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isRestoreDialogOpen} onOpenChange={setIsRestoreDialogOpen}>
        <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-lg bg-white border rounded-2xl shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-black text-slate-900">Restore event?</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-500 font-medium">
              This will restore the event "<span className="font-bold text-slate-700">{restoreTitle}</span>" to active event list.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 flex-col-reverse sm:flex-row">
            <AlertDialogCancel className="rounded-xl font-bold border-slate-200 hover:bg-slate-50">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRestoreEvent}
              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold border-none"
            >
              Restore Event
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isPermanentDeleteDialogOpen} onOpenChange={setIsPermanentDeleteDialogOpen}>
        <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-lg bg-white border rounded-2xl shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-black text-slate-900">Delete permanently?</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-500 font-medium">
              This will permanently delete the event "<span className="font-bold text-slate-700">{permanentDeleteTitle}</span>". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 flex-col-reverse sm:flex-row">
            <AlertDialogCancel className="rounded-xl font-bold border-slate-200 hover:bg-slate-50">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handlePermanentDeleteEvent}
              className="bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold border-none"
            >
              Delete Permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default EventList;
