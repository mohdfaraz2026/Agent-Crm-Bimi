import apiClient from './apiClient';

export const commissionService = {
  // Get all commissions
  getCommissions: async (params = {}) => {
    const response = await apiClient.get('/commissions', { params });
    return response.data;
  },

  // Get commission rules
  getRules: async (params = {}) => {
    const response = await apiClient.get('/commissions/rules', { params });
    return response.data;
  },

  // Create commission rule
  createRule: async (data) => {
    const response = await apiClient.post('/commissions/rules', data);
    return response.data;
  },

  // Update commission rule
  updateRule: async (id, data) => {
    const response = await apiClient.put(`/commissions/rules/${id}`, data);
    return response.data;
  },

  // Delete commission rule
  deleteRule: async (id) => {
    const response = await apiClient.delete(`/commissions/rules/${id}`);
    return response.data;
  },

  // Approve commission
  approveCommission: async (id) => {
    const response = await apiClient.put(`/commissions/${id}/approve`);
    return response.data;
  },

  // Get agent commissions (Helper using main list)
  getAgentCommissions: async (agentId) => {
    return commissionService.getCommissions({ agent_id: agentId });
  },

  // Commission Document Methods
  getCommissionDocuments: async (params = {}, options = {}) => {
    const { onlyDeleted = false } = options;
    const response = await apiClient.get(onlyDeleted ? '/commission-documents/trash' : '/commission-documents', { params });
    return response.data;
  },

  uploadCommissionDocument: async (upId, formData) => {
    const response = await apiClient.post(`/commission-documents/${upId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  },

  deleteCommissionDocument: async (id) => {
    const response = await apiClient.delete(`/commission-documents/${id}`);
    return response.data;
  },

  restoreCommissionDocument: async (id) => {
    const response = await apiClient.put(`/commission-documents/${id}/restore`);
    return response.data;
  },

  permanentlyDeleteCommissionDocument: async (id) => {
    const response = await apiClient.delete(`/commission-documents/${id}/permanent`);
    return response.data;
  },
};

export default commissionService;
