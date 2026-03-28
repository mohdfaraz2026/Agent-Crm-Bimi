import apiClient from './apiClient';

const notificationService = {
  getMyNotifications: async (limit = 20) => {
    const response = await apiClient.get('/notifications', { params: { limit } });
    return response.data;
  },

  getNotificationHistory: async ({ page = 1, limit = 20, fromDate, toDate } = {}) => {
    const params = { page, limit };
    if (fromDate) params.fromDate = fromDate;
    if (toDate) params.toDate = toDate;

    const response = await apiClient.get('/notifications/history', { params });
    return response.data;
  },

  markAsRead: async (notificationId) => {
    const response = await apiClient.patch(`/notifications/${notificationId}/read`);
    return response.data;
  },

  markAllAsRead: async () => {
    const response = await apiClient.patch('/notifications/read-all');
    return response.data;
  }
};

export default notificationService;
