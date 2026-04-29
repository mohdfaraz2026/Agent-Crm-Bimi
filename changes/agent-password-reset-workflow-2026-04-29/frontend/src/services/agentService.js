import apiClient from './apiClient';

export const agentService = {
  // Get all agents
  getAgents: async (params = {}) => {
    const response = await apiClient.get('/agents', { params });
    return response.data;
  },

  // Get trashed agents (Super Admin only)
  getTrashAgents: async (params = {}) => {
    const response = await apiClient.get('/agents/trash', { params });
    return response.data;
  },

  // Get unique agent locations
  getUniqueLocations: async (params = {}) => {
    const response = await apiClient.get('/agents/locations/unique', { params });
    return response.data;
  },

  // Get pending agents
  getPendingAgents: async () => {
    const response = await apiClient.get('/agents/pending');
    return response.data;
  },

  // Get agent by ID
  getAgentById: async (id) => {
    const response = await apiClient.get(`/agents/${id}`);
    return response.data;
  },

  // Create agent
  createAgent: async (data) => {
    const response = await apiClient.post('/agents', data);
    return response.data;
  },

  // Update agent
  updateAgent: async (id, data) => {
    const response = await apiClient.put(`/agents/${id}`, data);
    return response.data.data || response.data;
  },

  // Get dashboard statistics
  getDashboardStats: async () => {
    const response = await apiClient.get('/dashboard/agent');
    return response.data;
  },

  // Delete agent
  deleteAgent: async (id) => {
    const response = await apiClient.delete(`/agents/${id}`);
    return response.data;
  },

  // Restore trashed agent (Super Admin only)
  restoreAgent: async (id) => {
    const response = await apiClient.put(`/agents/${id}/restore`);
    return response.data;
  },

  // Permanently delete trashed agent (Super Admin only)
  permanentlyDeleteAgent: async (id) => {
    const response = await apiClient.delete(`/agents/${id}/permanent`);
    return response.data;
  },

  // Approve agent
  approveAgent: async (id, data) => {
    const response = await apiClient.put(`/agents/${id}/approve`, data);
    return response.data;
  },

  // Reject agent
  rejectAgent: async (id, data) => {
    const response = await apiClient.put(`/agents/${id}/reject`, data);
    return response.data;
  },

  // Update bank details
  updateBankDetails: async (id, data) => {
    const response = await apiClient.put(`/agents/${id}/bank-details`, data);
    return response.data.data || response.data;
  },


  // Upload document
  uploadDocument: async (id, formData) => {
    const response = await apiClient.post(`/agents/${id}/documents`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  // Upload bulk documents
  uploadBulkDocuments: async (id, formData) => {
    const response = await apiClient.post(`/agents/${id}/documents/bulk`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data', // Axios usually sets this automatically with FormData, but good to be explicit or let it handle boundary
      },
    });
    return response.data;
  },

  // Get agent universities
  getAgentUniversities: async (id) => {
    const response = await apiClient.get(`/agents/${id}/universities`);
    return response.data;
  },

  // Get agent commissions
  getAgentCommissions: async (id) => {
    const response = await apiClient.get(`/agents/${id}/commissions`);
    return response.data;
  },

  // Delete document
  deleteDocument: async (id, documentName) => {
    const response = await apiClient.delete(`/agents/${id}/documents/${documentName}`);
    return response.data;
  },

  // Toggle login permission
  toggleLoginPermission: async (id, canLogin) => {
    const response = await apiClient.patch(`/agents/${id}/toggle-permission`, { canLogin });
    return response.data;
  },

  // Download Bulk Upload Template
  downloadTemplate: async () => {
    const response = await apiClient.get('/agents/bulk/template', {
      responseType: 'blob', // Important for downloading files
    });
    return response.data;
  },

  // Bulk Upload Agents
  bulkUpload: async (formData) => {
    const response = await apiClient.post('/agents/bulk', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  // Get bulk upload email progress
  getBulkUploadProgress: async (jobId) => {
    const response = await apiClient.get(`/agents/bulk/jobs/${jobId}/progress`);
    return response.data;
  },

  // Get all bulk email jobs
  getAllBulkEmailJobs: async (params = {}) => {
    const response = await apiClient.get('/agents/bulk/jobs', { params });
    return response.data;
  },

  // Resend failed emails
  resendFailedEmails: async (jobId, data = {}) => {
    const response = await apiClient.post(`/agents/bulk/jobs/${jobId}/resend`, data);
    return response.data;
  },

  // Get bulk unique values for a field
  getBulkUniqueValues: async (field) => {
    const response = await apiClient.get('/agents/bulk/unique-values', { params: { field } });
    return response.data;
  },

  // Get count of records that will be updated
  getBulkUpdateCount: async (field, values) => {
    const response = await apiClient.get('/agents/bulk/update-count', { params: { field, values } });
    return response.data;
  },

  // Perform bulk field update
  bulkUpdateAgentData: async (data) => {
    const response = await apiClient.post('/agents/bulk/update-data', data);
    return response.data;
  },

  // Generate password reset token
  generateResetToken: async (id) => {
    const response = await apiClient.post(`/agents/${id}/generate-reset-token`);
    return response.data;
  },
};

export default agentService;
