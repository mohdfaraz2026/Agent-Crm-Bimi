import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiCalendar, FiEdit2, FiFilter, FiPlus, FiRefreshCw, FiSearch, FiTrash2 } from 'react-icons/fi';
import PageHeader from '../../components/layout/PageHeader';
import eventService from '../../services/eventService';
import agentService from '../../services/agentService';
import { useToast } from '../../components/ui/toast';

const EventList = () => {
  const navigate = useNavigate();
  const toast = useToast();

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 });

  const [filterInputs, setFilterInputs] = useState({ search: '', country: '', state: '', city: '' });
  const [appliedFilters, setAppliedFilters] = useState({ search: '', country: '', state: '', city: '' });
  const [locations, setLocations] = useState({ countries: [], states: [], cities: [] });

  const fetchEvents = async (page = 1) => {
    try {
      setLoading(true);
      const res = await eventService.getAdminEvents({
        page,
        limit: pagination.limit,
        search: appliedFilters.search,
        country: appliedFilters.country,
        state: appliedFilters.state,
        city: appliedFilters.city,
      });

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
  }, [appliedFilters]);

  useEffect(() => {
    const fetchLocations = async () => {
      try {
        const res = await agentService.getUniqueLocations({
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
  }, [filterInputs.country, filterInputs.state]);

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
    const empty = { search: '', country: '', state: '', city: '' };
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

  const handleDeleteEvent = async (eventId, title) => {
    const confirmed = window.confirm(`Delete event \"${title}\"?`);
    if (!confirmed) return;

    try {
      await eventService.deleteEvent(eventId);
      toast.success('Event deleted successfully');
      fetchEvents(1);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to delete event');
    }
  };

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Event Management' },
        ]}
      />

      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-black text-slate-900">Event Management</h1>
          <p className="text-sm text-slate-500 font-medium">Create and manage events for agents and students.</p>
        </div>

        <button
          onClick={() => navigate('/events/create')}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold"
        >
          <FiPlus size={16} />
          Create Event
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-5">
        <div className="flex items-center gap-2 mb-3">
          <FiFilter className="text-blue-600" />
          <h2 className="text-sm font-black text-slate-700 uppercase tracking-wider">Filters</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="text-xs font-semibold text-slate-500">Search</label>
            <div className="relative mt-1">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
              <input
                type="text"
                value={filterInputs.search}
                onChange={(e) => setFilterInputs((prev) => ({ ...prev, search: e.target.value }))}
                placeholder="Title / description"
                className="w-full border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500">Country</label>
            <select
              value={filterInputs.country}
              onChange={(e) => handleCountryChange(e.target.value)}
              className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
            >
              <option value="">All Countries</option>
              {locations.countries.map((country) => (
                <option key={country} value={country}>{country}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500">State</label>
            <select
              value={filterInputs.state}
              onChange={(e) => handleStateChange(e.target.value)}
              className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
            >
              <option value="">All States</option>
              {locations.states.map((state) => (
                <option key={state} value={state}>{state}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500">City</label>
            <select
              value={filterInputs.city}
              onChange={(e) => setFilterInputs((prev) => ({ ...prev, city: e.target.value }))}
              className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
            >
              <option value="">All Cities</option>
              {locations.cities.map((city) => (
                <option key={city} value={city}>{city}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex gap-2 mt-4">
          <button
            onClick={handleApplyFilters}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
          >
            Apply
          </button>
          <button
            onClick={handleResetFilters}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700"
          >
            Reset
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-600">Total Events: {pagination.total}</div>
          <button
            onClick={() => fetchEvents(pagination.page)}
            className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900"
          >
            <FiRefreshCw size={14} /> Refresh
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-slate-500">Loading events...</div>
        ) : events.length === 0 ? (
          <div className="p-8 text-center text-slate-500">No events found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Title</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Schedule</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Audience</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Agents</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Created By</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event._id} className="border-t border-slate-100">
                    <td className="px-4 py-3 align-top">
                      <div className="font-semibold text-slate-800">{event.title}</div>
                      <div className="text-xs text-slate-500 mt-1 line-clamp-2">{event.description}</div>
                      {event.targetUrl ? (
                        <a
                          href={event.targetUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-blue-600 hover:underline mt-1 inline-block"
                        >
                          Open URL
                        </a>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{formatDateTime(event.scheduleDate)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {event.includeAgents ? (
                          <span className="px-2 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">Agent</span>
                        ) : null}
                        {event.includeStudents ? (
                          <span className="px-2 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">Student</span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{event.assignedAgentCount || 0}</td>
                    <td className="px-4 py-3 text-slate-700">
                      <div className="font-medium">{event.createdBy?.name || 'N/A'}</div>
                      <div className="text-xs text-slate-500">{event.createdBy?.role || ''}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => navigate(`/events/${event._id}/edit`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold"
                        >
                          <FiEdit2 size={12} /> Edit
                        </button>
                        <button
                          onClick={() => handleDeleteEvent(event._id, event.title)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold"
                        >
                          <FiTrash2 size={12} /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination.totalPages > 1 ? (
          <div className="p-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              disabled={pagination.page <= 1}
              onClick={() => fetchEvents(pagination.page - 1)}
              className="px-3 py-1.5 border border-slate-200 rounded-md text-sm disabled:opacity-50"
            >
              Prev
            </button>
            <span className="text-sm text-slate-600">
              Page {pagination.page} / {pagination.totalPages}
            </span>
            <button
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => fetchEvents(pagination.page + 1)}
              className="px-3 py-1.5 border border-slate-200 rounded-md text-sm disabled:opacity-50"
            >
              Next
            </button>
          </div>
        ) : null}
      </div>

      <div className="mt-5 flex items-center gap-2 text-xs text-slate-500">
        <FiCalendar />
        <span>Filters + search follow the same global behavior with active location filters.</span>
      </div>
    </div>
  );
};

export default EventList;
