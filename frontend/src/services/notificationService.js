import apiClient from './apiClient';

const notificationService = {
  getMyNotifications: async (limit = 20) => {
    const response = await apiClient.get('/notifications', { params: { limit } });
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
