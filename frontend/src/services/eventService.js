import apiClient from './apiClient';

export const eventService = {
  createEvent: async (formData) => {
    const response = await apiClient.post('/events', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  getAdminEvents: async (params = {}) => {
    const response = await apiClient.get('/events', { params });
    return response.data;
  },

  getEligibleAgents: async (params = {}) => {
    const response = await apiClient.get('/events/eligible-agents', { params });
    return response.data;
  },

  getFilteredAgentIds: async (params = {}) => {
    const response = await apiClient.get('/events/eligible-agents', {
      params: {
        ...params,
        idsOnly: true,
      },
    });
    return response.data;
  },

  getEligibleStudents: async (params = {}) => {
    const response = await apiClient.get('/events/eligible-students', { params });
    return response.data;
  },

  getStudentLocations: async (params = {}) => {
    const response = await apiClient.get('/events/student-locations', { params });
    return response.data;
  },



  getEventById: async (id) => {
    const response = await apiClient.get(`/events/${id}`);
    return response.data;
  },

  updateEvent: async (id, formData) => {
    const response = await apiClient.put(`/events/${id}`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  deleteEvent: async (id) => {
    const response = await apiClient.delete(`/events/${id}`);
    return response.data;
  },

  getAgentMyEvents: async (params = {}) => {
    const response = await apiClient.get('/events/agent/my-events', { params });
    return response.data;
  },

  getStudentMyEvents: async (params = {}) => {
    const response = await apiClient.get('/events/student/my-events', { params });
    return response.data;
  },
};

export default eventService;
