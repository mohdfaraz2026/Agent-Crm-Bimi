import React, { useEffect, useState } from 'react';
import { FiCalendar, FiExternalLink, FiRefreshCw, FiSearch, FiClock, FiEye, FiX } from 'react-icons/fi';
import PageHeader from '../../components/layout/PageHeader';
import eventService from '../../services/eventService';
import { useToast } from '../../components/ui/toast';
import { getFullUrl } from '../../utils/helpers';
import Modal from '../../components/common/Modal';
import CountdownTimer from '../../components/common/CountdownTimer';

const StudentMyEvents = () => {
  const toast = useToast();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [timeStatus, setTimeStatus] = useState('upcoming'); // 'upcoming' or 'past'
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, totalPages: 0 });
  
  // Modal State
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const fetchEvents = async (page = 1) => {
    try {
      setLoading(true);
      const res = await eventService.getStudentMyEvents({
        page,
        limit: pagination.limit,
        search: appliedSearch,
        timeStatus: timeStatus,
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
  }, [appliedSearch, timeStatus]);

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
      hour12: true
    });
  };

  const openEventDetails = (event) => {
    setSelectedEvent(event);
    setIsModalOpen(true);
  };

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Event and Webinar' },
        ]}
      />

      {/* Header Section */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6 mb-8">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Event and Webinar</h1>
          <p className="text-sm sm:text-base text-slate-500 font-medium">Discover and join upcoming sessions.</p>
        </div>

        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-4 w-full xl:w-auto">
          {/* Tabs */}
          <div className="flex p-1 bg-slate-200/50 rounded-xl w-full lg:w-fit overflow-x-auto no-scrollbar">
            {[
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'past', label: 'History' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setTimeStatus(tab.id)}
                className={`flex-1 lg:flex-none px-6 py-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                  timeStatus === tab.id
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-2 w-full lg:w-auto">
            <div className="relative w-full sm:w-64 lg:w-72">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && setAppliedSearch(search)}
                placeholder="Search webinars..."
                className="w-full border border-slate-200 rounded-lg pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white"
              />
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={() => setAppliedSearch(search)}
                className="flex-1 sm:flex-none px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-bold transition-colors shadow-sm"
              >
                Search
              </button>
              <button
                onClick={() => {
                  setSearch('');
                  setAppliedSearch('');
                }}
                className="px-4 py-2.5 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 text-sm font-bold transition-colors text-slate-700"
              >
                Reset
              </button>
              <button
                onClick={() => fetchEvents(pagination.page)}
                className="p-2.5 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 transition-colors text-slate-600"
                title="Refresh"
              >
                <FiRefreshCw size={18} className={loading ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl h-[400px] animate-pulse">
              <div className="aspect-video bg-slate-100 mb-4"></div>
              <div className="p-5 space-y-4">
                <div className="h-6 bg-slate-100 rounded w-3/4"></div>
                <div className="h-4 bg-slate-100 rounded w-full"></div>
                <div className="h-4 bg-slate-100 rounded w-2/3"></div>
              </div>
            </div>
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-20 text-center shadow-sm">
          <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
            <FiCalendar className="text-slate-300" size={40} />
          </div>
          <h3 className="text-xl font-bold text-slate-900">No events found</h3>
          <p className="text-slate-500 mt-2 max-w-xs mx-auto">
            {appliedSearch ? `No webinars matching "${appliedSearch}"` : "There are no events listed here yet."}
          </p>
          {(appliedSearch || timeStatus !== 'upcoming') && (
            <button 
              onClick={() => { setSearch(''); setAppliedSearch(''); setTimeStatus('upcoming'); }}
              className="mt-6 text-blue-600 font-bold hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {events.map((event) => {
            const isUpcoming = new Date(event.scheduleDate) > new Date();
            return (
              <div 
                key={event._id} 
                className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col h-full"
              >
                {/* Image Section */}
                <div className="relative aspect-video overflow-hidden border-b border-slate-100">
                  {event.imageUrl ? (
                    <img
                      src={getFullUrl(event.imageUrl)}
                      alt={event.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-slate-50 flex items-center justify-center text-slate-300">
                      <FiCalendar size={32} />
                    </div>
                  )}
                  
                  {/* Status Overlay */}
                  <div className="absolute top-3 right-3">
                    {isUpcoming ? (
                      <div className="bg-blue-600 text-white px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider shadow-sm">
                        Upcoming
                      </div>
                    ) : (
                      <div className="bg-slate-600 text-white px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider shadow-sm">
                        Ended
                      </div>
                    )}
                  </div>
                </div>

                {/* Content Section */}
                <div className="p-4 flex-1 flex flex-col">
                  <h3 className="text-base font-bold text-slate-900 line-clamp-2 leading-snug mb-2">
                    {event.title}
                  </h3>

                  <p className="text-sm text-slate-500 line-clamp-2 mb-4 leading-normal flex-1">
                    {event.description}
                  </p>

                  {/* Meta Information */}
                  <div className="flex flex-wrap items-center justify-between gap-3 mt-auto pt-4 border-t border-slate-50">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 text-slate-600">
                        <FiCalendar size={14} className="text-blue-600" />
                        <span className="text-xs font-semibold">{formatSchedule(event.scheduleDate)}</span>
                      </div>
                      {isUpcoming && <CountdownTimer targetDate={event.scheduleDate} variant="card" />}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openEventDetails(event)}
                        className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-md text-xs font-bold transition-colors shadow-sm"
                      >
                        View Details
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="mt-12 flex items-center justify-center gap-4">
          <button
            disabled={pagination.page <= 1}
            onClick={() => fetchEvents(pagination.page - 1)}
            className="flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-600 disabled:opacity-30 hover:bg-slate-50 transition-colors"
          >
            ←
          </button>
          <div className="flex items-center gap-2">
            {[...Array(pagination.totalPages)].map((_, i) => (
              <button
                key={i}
                onClick={() => fetchEvents(i + 1)}
                className={`w-10 h-10 rounded-xl text-sm font-bold transition-all ${
                  pagination.page === i + 1
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/30'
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
            className="flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-600 disabled:opacity-30 hover:bg-slate-50 transition-colors"
          >
            →
          </button>
        </div>
      )}

      {/* Details Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Event / Webinar Details"
        size="lg"
        showCloseButton={true}
      >
        {selectedEvent && (
          <div className="space-y-8 pb-4">
            {/* Header Section with Simple Border */}
            <div className="relative group overflow-hidden rounded-xl border border-slate-200 shadow-md bg-slate-100">
              {selectedEvent.imageUrl ? (
                <div className="relative aspect-video w-full overflow-hidden">
                  <img
                    src={getFullUrl(selectedEvent.imageUrl)}
                    alt={selectedEvent.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                  {/* Title Overlay */}
                  <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10 bg-gradient-to-t from-slate-900/90 via-slate-900/40 to-transparent">
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center gap-3">
                        <span className="px-3 py-1 bg-blue-600 text-white text-[10px] font-bold uppercase tracking-widest rounded-md shadow-lg">
                          {new Date(selectedEvent.scheduleDate) > new Date() ? 'Upcoming' : 'Recorded'}
                        </span>
                        <div className="flex items-center gap-2 text-white/90 text-sm font-bold">
                          <FiClock size={16} className="text-blue-300" />
                          {formatSchedule(selectedEvent.scheduleDate)}
                        </div>
                      </div>
                      <h2 style={{color:'white'}} className="text-xl sm:text-3xl font-bold leading-tight tracking-tight">
                        {selectedEvent.title}
                      </h2>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="aspect-video w-full bg-slate-900 flex flex-col items-center justify-center p-10 text-center">
                   <FiCalendar size={60} className="text-slate-700 mb-4" />
                   <h2 className="text-3xl font-black text-white">{selectedEvent.title}</h2>
                </div>
              )}
            </div>

            {/* Combined Countdown & Access Card (Simple) */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-100">
                {/* Countdown Half */}
                <div className="p-8 bg-slate-50/30">
                  {new Date(selectedEvent.scheduleDate) > new Date() ? (
                    <div className="flex flex-col items-center justify-center text-center gap-6">
                      <div className="space-y-1">
                        <h3 className="text-lg font-bold text-slate-900">Starts In...</h3>
                        <p className="text-slate-500 text-xs">Prepare for the session!</p>
                      </div>
                      <CountdownTimer targetDate={selectedEvent.scheduleDate} variant="modal" />
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center text-center h-full py-10">
                      <div className="p-4 bg-slate-100 rounded-full text-slate-400 mb-4">
                        <FiClock size={32} />
                      </div>
                      <h3 className="text-xl font-bold text-slate-900">Webinar Ended</h3>
                      <p className="text-slate-500 text-sm">This session has concluded.</p>
                    </div>
                  )}
                </div>

                {/* Access Point Half */}
                <div className="p-8">
                  <div className="flex flex-col h-full justify-center">
                    <div className="mb-6">
                      <h4 className="text-lg font-bold text-slate-900 mb-1">Access Point</h4>
                      <p className="text-slate-500 text-xs font-semibold uppercase tracking-widest">Join the Webinar Hub</p>
                    </div>
                    
                    {selectedEvent.targetUrl ? (
                      <div className="space-y-4">
                        <a
                          href={selectedEvent.targetUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-center gap-2 w-full py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all shadow-sm active:scale-95 text-sm"
                        >
                          Launch Session <FiExternalLink size={18} />
                        </a>
                        <p className="text-[14px] text-center text-slate-400 font-medium">
                          Secure link authenticated for your profile
                        </p>
                      </div>
                    ) : (
                      <div className="text-center p-6 border-2 border-dashed border-slate-100 rounded-xl">
                        <p className="text-slate-400 text-xs font-medium">
                          Meeting link will be available soon.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Simplified About Section */}
            <div className="pt-8 border-t border-slate-100">
              <h3 className="text-lg font-bold text-slate-900 mb-4">About the Webinar</h3>
              <p className="text-slate-600 whitespace-pre-line leading-relaxed text-base">
                {selectedEvent.description || 'No description provided.'}
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default StudentMyEvents;
