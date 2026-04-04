import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiBell, FiCalendar, FiEye, FiFilter } from 'react-icons/fi';
import notificationService from '../../services/notificationService';
import PageHeader from '../../components/layout/PageHeader';

const DEFAULT_LIMIT = 20;

const formatDateTime = (value) => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';

  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const NotificationsPage = () => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [filters, setFilters] = useState({ fromDate: '', toDate: '' });

  const fetchNotificationHistory = useCallback(async ({ nextPage = 1, fromDate = '', toDate = '' } = {}) => {
    try {
      setLoading(true);
      const response = await notificationService.getNotificationHistory({
        page: nextPage,
        limit: DEFAULT_LIMIT,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined
      });

      const items = response?.data || [];
      const pagination = response?.pagination || {};

      setNotifications(items);
      setPage(Number(pagination.page) || nextPage);
      setTotalPages(Number(pagination.totalPages) || 1);
      setTotalItems(Number(pagination.total) || items.length || 0);
    } catch (error) {
      console.error('Failed to fetch notification history', error);
      setNotifications([]);
      setTotalPages(1);
      setTotalItems(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotificationHistory({ nextPage: 1 });
  }, [fetchNotificationHistory]);

  const onFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
  };

  const applyFilter = () => {
    fetchNotificationHistory({
      nextPage: 1,
      fromDate: filters.fromDate,
      toDate: filters.toDate
    });
  };

  const resetFilter = () => {
    setFilters({ fromDate: '', toDate: '' });
    fetchNotificationHistory({ nextPage: 1 });
  };

  const resolveNotificationPath = useCallback((notification) => {
    const redirectPath = notification?.metadata?.redirectPath;
    if (typeof redirectPath === 'string' && redirectPath.trim()) {
      return redirectPath.trim();
    }

    const applicationId = notification?.metadata?.applicationId;
    if (applicationId) {
      return `/applications/${applicationId}`;
    }

    if (
      notification?.type === 'partner_application_submitted' ||
      notification?.metadata?.agentApplicationId
    ) {
      return '/agent-application';
    }

    if (notification?.type === 'student_registration' || notification?.metadata?.studentId) {
      return `/students/${notification.metadata.studentId}`;
    }

    return null;
  }, []);

  const handleViewApplication = useCallback(async (notification) => {
    if (!notification?.isRead) {
      try {
        await notificationService.markAsRead(notification._id);
        setNotifications((prev) => prev.map((item) => (
          item._id === notification._id
            ? { ...item, isRead: true, readAt: new Date().toISOString() }
            : item
        )));
      } catch (error) {
        console.error('Failed to mark notification as read', error);
      }
    }

    const targetPath = resolveNotificationPath(notification);
    if (targetPath) {
      navigate(targetPath);
    }
  }, [navigate, resolveNotificationPath]);

  const hasPrev = page > 1;
  const hasNext = page < totalPages;
  const hasActiveFilters = Boolean(filters.fromDate || filters.toDate);
  const unreadOnPage = notifications.filter((item) => !item?.isRead).length;

  const pageTitle = useMemo(() => 'Notifications', []);
  const pageSubtitle = useMemo(() => (
    hasActiveFilters
      ? `Showing filtered results • Total: ${totalItems}`
      : `Last 30 days activity • Total: ${totalItems}`
  ), [hasActiveFilters, totalItems]);

  return (
    <div className="p-4 md:p-6 lg:p-8">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Notifications' }
        ]}
      />

      <div className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 md:px-6 py-4 border-b border-gray-100 bg-gray-50/60">
          <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
            <div className="flex items-center gap-3 text-sm font-semibold text-gray-700">
              <FiFilter className="text-primary-600" size={16} />
              <span>Filter Notifications</span>
              {hasActiveFilters && (
                <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-700 text-xs font-bold">
                  Active
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 w-full xl:w-auto">
              <label className="relative">
                <span className="sr-only">From date</span>
                <FiCalendar className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                <input
                  type="date"
                  value={filters.fromDate}
                  onChange={(e) => onFilterChange('fromDate', e.target.value)}
                  className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary-500/20"
                />
              </label>

              <label className="relative">
                <span className="sr-only">To date</span>
                <FiCalendar className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                <input
                  type="date"
                  value={filters.toDate}
                  onChange={(e) => onFilterChange('toDate', e.target.value)}
                  className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary-500/20"
                />
              </label>

              <button
                type="button"
                onClick={applyFilter}
                className="h-10 px-4 rounded-xl bg-primary-600 text-white text-sm font-semibold hover:bg-primary-700 transition-colors"
              >
                Apply
              </button>
              <button
                type="button"
                onClick={resetFilter}
                className="h-10 px-4 rounded-xl border border-gray-200 bg-white text-gray-700 text-sm font-semibold hover:bg-gray-50 transition-colors"
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        <div className="px-4 md:px-6 py-3 border-b border-gray-100 flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 font-semibold">Page: {page}/{totalPages}</span>
          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">On this page: {notifications.length}</span>
          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 font-semibold">Unread: {unreadOnPage}</span>
        </div>

        <div className="p-4 md:p-6">
        {loading ? (
          <div className="py-14 text-center text-sm text-gray-500">Loading notifications...</div>
        ) : notifications.length === 0 ? (
          <div className="py-14 text-center">
            <div className="h-12 w-12 rounded-full bg-gray-50 flex items-center justify-center mx-auto mb-3">
              <FiBell className="text-gray-300" size={24} />
            </div>
            <p className="text-sm text-gray-500 font-medium">No notifications found</p>
          </div>
        ) : (
          <div className="space-y-3">
            {notifications.map((notification) => (
              <div
                key={notification._id}
                className={`border rounded-xl p-3 md:p-4 flex items-start justify-between gap-3 transition-colors ${notification.isRead ? 'border-gray-200 bg-white hover:bg-gray-50/70' : 'border-blue-200 bg-blue-50/60 hover:bg-blue-50'}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                    {notification.title}
                    {!notification.isRead && (
                      <span className="inline-flex h-2 w-2 rounded-full bg-blue-500" />
                    )}
                  </p>
                  <p className="text-sm text-gray-600 mt-0.5">{notification.message}</p>
                  <p className="text-xs text-gray-400 mt-2">{formatDateTime(notification.createdAt)}</p>
                </div>

                <button
                  type="button"
                  onClick={() => handleViewApplication(notification)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <FiEye size={14} />
                  View
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-5 pt-4 border-t border-gray-100">
          <p className="text-sm text-gray-500">Page {page} of {totalPages}</p>
          <div className="flex items-center gap-2 sm:justify-end">
            <button
              type="button"
              disabled={!hasPrev || loading}
              onClick={() => fetchNotificationHistory({ nextPage: page - 1, fromDate: filters.fromDate, toDate: filters.toDate })}
              className="h-9 px-4 rounded-lg border border-gray-200 text-sm font-semibold text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={!hasNext || loading}
              onClick={() => fetchNotificationHistory({ nextPage: page + 1, fromDate: filters.fromDate, toDate: filters.toDate })}
              className="h-9 px-4 rounded-lg border border-gray-200 text-sm font-semibold text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
};

export default NotificationsPage;
