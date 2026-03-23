import React, { useEffect, useState } from 'react';
import { FiCalendar, FiExternalLink, FiRefreshCw, FiSearch } from 'react-icons/fi';
import PageHeader from '../../components/layout/PageHeader';
import eventService from '../../services/eventService';
import { useToast } from '../../components/ui/toast';
import { getFullUrl } from '../../utils/helpers';

const StudentMyEvents = () => {
  const toast = useToast();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 });

  const fetchEvents = async (page = 1) => {
    try {
      setLoading(true);
      const res = await eventService.getStudentMyEvents({
        page,
        limit: pagination.limit,
        search: appliedSearch,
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
  }, [appliedSearch]);

  const formatSchedule = (value) => {
    if (!value) return 'N/A';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'N/A';
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'My Events' },
        ]}
      />

      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-black text-slate-900">My Events</h1>
          <p className="text-sm text-slate-500 font-medium">Events shared for your student account.</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events"
              className="border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm w-52"
            />
          </div>
          <button
            onClick={() => setAppliedSearch(search)}
            className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold"
          >
            Search
          </button>
          <button
            onClick={() => {
              setSearch('');
              setAppliedSearch('');
            }}
            className="px-3 py-2 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 text-sm font-semibold"
          >
            Reset
          </button>
          <button
            onClick={() => fetchEvents(pagination.page)}
            className="p-2 border border-slate-200 rounded-lg bg-white hover:bg-slate-50"
            title="Refresh"
          >
            <FiRefreshCw size={14} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500">Loading events...</div>
      ) : events.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500">No events available.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {events.map((event) => (
            <div key={event._id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              {event.imageUrl ? (
                <img
                  src={getFullUrl(event.imageUrl)}
                  alt={event.title}
                  className="w-full h-36 object-cover rounded-lg mb-3 border border-slate-100"
                />
              ) : null}

              <h3 className="text-base font-black text-slate-900 line-clamp-2">{event.title}</h3>
              <p className="text-sm text-slate-600 mt-2 line-clamp-3">{event.description}</p>

              <div className="mt-3 inline-flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                <FiCalendar size={12} />
                {formatSchedule(event.scheduleDate)}
              </div>

              {event.targetUrl ? (
                <a
                  href={event.targetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-700"
                >
                  <FiExternalLink size={14} /> Open Link
                </a>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {pagination.totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            disabled={pagination.page <= 1}
            onClick={() => fetchEvents(pagination.page - 1)}
            className="px-3 py-1.5 border border-slate-200 rounded-md text-sm disabled:opacity-50"
          >
            Prev
          </button>
          <span className="text-sm text-slate-600">Page {pagination.page} / {pagination.totalPages}</span>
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
  );
};

export default StudentMyEvents;
