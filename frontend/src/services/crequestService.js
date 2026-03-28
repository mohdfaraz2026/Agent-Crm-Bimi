import apiClient from './apiClient';

export const crequestService = {
  // ── Stages ────────────────────────────────────────────────────────────────
  getStages: () => apiClient.get('/crequests/stages').then(r => r.data),
  getAllStages: () => apiClient.get('/crequests/stages/all').then(r => r.data),
  createStage: (data) => apiClient.post('/crequests/stages', data).then(r => r.data),
  updateStage: (id, data) => apiClient.put(`/crequests/stages/${id}`, data).then(r => r.data),
  deleteStage: (id) => apiClient.delete(`/crequests/stages/${id}`).then(r => r.data),

  // ── Agent ─────────────────────────────────────────────────────────────────
  getMyRequests: (params = {}) => apiClient.get('/crequests/my', { params }).then(r => r.data),
  getMyRM: () => apiClient.get('/crequests/rm-info').then(r => r.data),
  createRequest: (data) => apiClient.post('/crequests', data).then(r => r.data),

  // ── Counsellor ────────────────────────────────────────────────────────────
  getAssignedRequests: (params = {}) => apiClient.get('/crequests/assigned', { params }).then(r => r.data),

  // ── Admin ─────────────────────────────────────────────────────────────────
  getAllRequests: (params = {}) => apiClient.get('/crequests', { params }).then(r => r.data),

  // ── Shared ────────────────────────────────────────────────────────────────
  getRequestById: (id) => apiClient.get(`/crequests/${id}`).then(r => r.data),
  replyToRequest: (id, message, stage = null, attachments = []) => {
    if (attachments && attachments.length > 0) {
      const formData = new FormData();
      if (message) formData.append('message', message);
      if (stage) formData.append('stage', stage);
      for (const file of attachments) formData.append('attachments', file);
      return apiClient.post(`/crequests/${id}/reply`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      }).then(r => r.data);
    }
    return apiClient.post(`/crequests/${id}/reply`, { message, stage }).then(r => r.data);
  },
  updateStatus: (id, status) => apiClient.put(`/crequests/${id}/status`, { status }).then(r => r.data),
  markAsRead: (id) => apiClient.post(`/crequests/${id}/read`).then(r => r.data),
  deleteRequest: (id) => apiClient.delete(`/crequests/${id}`).then(r => r.data)
};

export default crequestService;
