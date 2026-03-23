import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FiArrowLeft, FiCheckSquare, FiFilter, FiSearch, FiUsers } from 'react-icons/fi';
import PageHeader from '../../components/layout/PageHeader';
import eventService from '../../services/eventService';
import agentService from '../../services/agentService';
import { useToast } from '../../components/ui/toast';

const toInputDateTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const pad = (num) => String(num).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
};

const CreateEvent = () => {
  const navigate = useNavigate();
  const { id: eventId } = useParams();
  const toast = useToast();
  const isEditMode = Boolean(eventId);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    scheduleDate: '',
    targetUrl: '',
    includeAgents: true,
    includeStudents: false,
    image: null,
  });
  const [submitting, setSubmitting] = useState(false);
  const [loadingEvent, setLoadingEvent] = useState(false);
  const [existingImageUrl, setExistingImageUrl] = useState('');

  const [filterInputs, setFilterInputs] = useState({ search: '', country: '', state: '', city: '' });
  const [appliedFilters, setAppliedFilters] = useState({ search: '', country: '', state: '', city: '' });
  const [locations, setLocations] = useState({ countries: [], states: [], cities: [] });

  const [agents, setAgents] = useState([]);
  const [loadingAgents, setLoadingAgents] = useState(false);
  const [selectingAllFiltered, setSelectingAllFiltered] = useState(false);
  const [selectedAgentIds, setSelectedAgentIds] = useState([]);
  const [agentPagination, setAgentPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 });

  const selectedSet = useMemo(() => new Set(selectedAgentIds), [selectedAgentIds]);

  const fetchAgents = async (page = 1) => {
    try {
      setLoadingAgents(true);
      const res = await eventService.getEligibleAgents({
        page,
        limit: agentPagination.limit,
        search: appliedFilters.search,
        country: appliedFilters.country,
        state: appliedFilters.state,
        city: appliedFilters.city,
      });

      setAgents(res?.data || []);
      setAgentPagination((prev) => ({
        ...prev,
        page: res?.pagination?.page || page,
        total: res?.pagination?.total || 0,
        totalPages: res?.pagination?.totalPages || 0,
      }));
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to load agents');
    } finally {
      setLoadingAgents(false);
    }
  };

  useEffect(() => {
    fetchAgents(1);
  }, [appliedFilters]);

  useEffect(() => {
    if (!isEditMode || !eventId) return;

    const fetchEvent = async () => {
      try {
        setLoadingEvent(true);
        const res = await eventService.getEventById(eventId);
        const event = res?.data;

        if (!event) {
          toast.error('Event not found');
          navigate('/events');
          return;
        }

        setFormData((prev) => ({
          ...prev,
          title: event.title || '',
          description: event.description || '',
          scheduleDate: toInputDateTime(event.scheduleDate),
          targetUrl: event.targetUrl || '',
          includeAgents: Boolean(event.includeAgents),
          includeStudents: Boolean(event.includeStudents),
          image: null,
        }));

        setExistingImageUrl(event.imageUrl || '');
        setSelectedAgentIds(
          (event.agentIds || [])
            .map((agent) => String(agent?._id || agent))
            .filter(Boolean)
        );
      } catch (error) {
        toast.error(error?.response?.data?.message || 'Failed to load event details');
        navigate('/events');
      } finally {
        setLoadingEvent(false);
      }
    };

    fetchEvent();
  }, [isEditMode, eventId, navigate, toast]);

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

  const toggleAgentSelection = (agentId) => {
    setSelectedAgentIds((prev) => {
      if (prev.includes(agentId)) {
        return prev.filter((id) => id !== agentId);
      }
      return [...prev, agentId];
    });
  };

  const handleSelectCurrentPage = () => {
    const pageIds = agents.map((agent) => agent._id);
    const isEverySelected = pageIds.every((id) => selectedSet.has(id));

    if (isEverySelected) {
      setSelectedAgentIds((prev) => prev.filter((id) => !pageIds.includes(id)));
      return;
    }

    setSelectedAgentIds((prev) => Array.from(new Set([...prev, ...pageIds])));
  };

  const handleSelectAllFiltered = async () => {
    try {
      setSelectingAllFiltered(true);
      const res = await eventService.getFilteredAgentIds({
        search: appliedFilters.search,
        country: appliedFilters.country,
        state: appliedFilters.state,
        city: appliedFilters.city,
      });

      const allIds = res?.data?.agentIds || [];
      setSelectedAgentIds(allIds.map((id) => String(id)));
      toast.success(`Selected ${allIds.length} agents`);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to select all filtered agents');
    } finally {
      setSelectingAllFiltered(false);
    }
  };

  const handleClearSelection = () => {
    setSelectedAgentIds([]);
  };

  const handleSubmitEvent = async (e) => {
    e.preventDefault();

    if (!formData.title.trim() || !formData.description.trim() || !formData.scheduleDate || !formData.targetUrl.trim()) {
      toast.error('Title, description, schedule date and URL are required');
      return;
    }

    if (!formData.includeAgents && !formData.includeStudents) {
      toast.error('Select at least one audience: Agent or Student');
      return;
    }

    if (!selectedAgentIds.length) {
      toast.error('Please select at least one agent');
      return;
    }

    try {
      setSubmitting(true);
      const payload = new FormData();
      payload.append('title', formData.title.trim());
      payload.append('description', formData.description.trim());
      payload.append('scheduleDate', formData.scheduleDate);
      payload.append('targetUrl', formData.targetUrl.trim());
      payload.append('includeAgents', String(formData.includeAgents));
      payload.append('includeStudents', String(formData.includeStudents));
      payload.append('agentIds', JSON.stringify(selectedAgentIds));

      if (formData.image) {
        payload.append('image', formData.image);
      }

      if (isEditMode) {
        await eventService.updateEvent(eventId, payload);
        toast.success('Event updated successfully');
      } else {
        await eventService.createEvent(payload);
        toast.success('Event created successfully');
      }
      navigate('/events');
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          `Failed to ${isEditMode ? 'update' : 'create'} event`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isCurrentPageFullySelected =
    agents.length > 0 && agents.every((agent) => selectedSet.has(agent._id));

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Event Management', link: '/events' },
          { label: isEditMode ? 'Edit Event' : 'Create Event' },
        ]}
      />

      <div className="flex items-center justify-between mb-5">
        <h1 className="text-2xl font-black text-slate-900">
          {isEditMode ? 'Edit Event' : 'Create Event'}
        </h1>
        <button
          onClick={() => navigate('/events')}
          className="inline-flex items-center gap-2 px-3 py-2 border border-slate-200 rounded-lg bg-white text-sm font-semibold text-slate-700"
        >
          <FiArrowLeft size={14} /> Back to List
        </button>
      </div>

      {loadingEvent ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500">
          Loading event details...
        </div>
      ) : (
      <form onSubmit={handleSubmitEvent} className="space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-black uppercase tracking-wider text-slate-700 mb-3">Event Details</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-500">Title *</label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData((prev) => ({ ...prev, title: e.target.value }))}
                className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                placeholder="Event title"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-500">Schedule Date *</label>
              <input
                type="datetime-local"
                value={formData.scheduleDate}
                onChange={(e) => setFormData((prev) => ({ ...prev, scheduleDate: e.target.value }))}
                className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="text-xs font-semibold text-slate-500">Description *</label>
              <textarea
                rows={4}
                value={formData.description}
                onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                placeholder="Event description"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-500">URL *</label>
              <input
                type="url"
                value={formData.targetUrl}
                onChange={(e) => setFormData((prev) => ({ ...prev, targetUrl: e.target.value }))}
                className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                placeholder="https://example.com"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-500">Image (Optional)</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, image: e.target.files?.[0] || null }))
                }
                className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
              {isEditMode && existingImageUrl && !formData.image ? (
                <p className="mt-1 text-xs text-slate-500">Current image is preserved unless you upload a new one.</p>
              ) : null}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-5">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={formData.includeAgents}
                onChange={(e) => setFormData((prev) => ({ ...prev, includeAgents: e.target.checked }))}
              />
              Agent
            </label>

            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={formData.includeStudents}
                onChange={(e) => setFormData((prev) => ({ ...prev, includeStudents: e.target.checked }))}
              />
              Agent Students
            </label>

            <div className="text-xs text-slate-500">
              Default: Agent checked. If "Agent Students" selected, selected agents ke students ko bhi event dikhega.
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <FiUsers className="text-blue-600" />
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-700">Select Agents</h2>
            </div>
            <div className="text-xs font-semibold text-slate-500">Selected: {selectedAgentIds.length}</div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <div>
              <label className="text-xs font-semibold text-slate-500">Search</label>
              <div className="relative mt-1">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                <input
                  type="text"
                  value={filterInputs.search}
                  onChange={(e) => setFilterInputs((prev) => ({ ...prev, search: e.target.value }))}
                  className="w-full border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm"
                  placeholder="Name / company / email"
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

          <div className="flex flex-wrap items-center gap-2 mb-4">
            <button
              type="button"
              onClick={handleApplyFilters}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
            >
              <FiFilter size={14} /> Apply
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={handleSelectCurrentPage}
              disabled={!agents.length}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700 disabled:opacity-50"
            >
              <FiCheckSquare size={14} />
              {isCurrentPageFullySelected ? 'Unselect Current Page' : 'Select Current Page'}
            </button>
            <button
              type="button"
              onClick={handleSelectAllFiltered}
              disabled={selectingAllFiltered}
              className="px-3 py-2 text-sm rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
            >
              {selectingAllFiltered ? 'Selecting...' : 'Select All Filtered'}
            </button>
            <button
              type="button"
              onClick={handleClearSelection}
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700"
            >
              Clear Selection
            </button>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            {loadingAgents ? (
              <div className="p-6 text-center text-sm text-slate-500">Loading agents...</div>
            ) : agents.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">No agents found for applied filters.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold text-slate-600 w-12">Select</th>
                      <th className="px-3 py-2 text-left font-semibold text-slate-600">Agent</th>
                      <th className="px-3 py-2 text-left font-semibold text-slate-600">Company</th>
                      <th className="px-3 py-2 text-left font-semibold text-slate-600">Location</th>
                    </tr>
                  </thead>
                  <tbody>
                    {agents.map((agent) => (
                      <tr key={agent._id} className="border-t border-slate-100">
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            checked={selectedSet.has(agent._id)}
                            onChange={() => toggleAgentSelection(agent._id)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-800">{`${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'N/A'}</div>
                          <div className="text-xs text-slate-500">{agent.email || 'N/A'}</div>
                        </td>
                        <td className="px-3 py-2 text-slate-700">{agent.companyName || 'N/A'}</td>
                        <td className="px-3 py-2 text-slate-700">{[agent.city, agent.state, agent.country].filter(Boolean).join(', ') || 'N/A'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {agentPagination.totalPages > 1 ? (
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={agentPagination.page <= 1}
                onClick={() => fetchAgents(agentPagination.page - 1)}
                className="px-3 py-1.5 border border-slate-200 rounded-md text-sm disabled:opacity-50"
              >
                Prev
              </button>
              <span className="text-sm text-slate-600">
                Page {agentPagination.page} / {agentPagination.totalPages}
              </span>
              <button
                type="button"
                disabled={agentPagination.page >= agentPagination.totalPages}
                onClick={() => fetchAgents(agentPagination.page + 1)}
                className="px-3 py-1.5 border border-slate-200 rounded-md text-sm disabled:opacity-50"
              >
                Next
              </button>
            </div>
          ) : null}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold disabled:opacity-60"
          >
            {submitting
              ? isEditMode
                ? 'Updating...'
                : 'Creating...'
              : isEditMode
                ? 'Update Event'
                : 'Create Event'}
          </button>
        </div>
      </form>
      )}
    </div>
  );
};

export default CreateEvent;
