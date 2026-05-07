import apiClient from './apiClient';

export const studentService = {
  // Get all students with optional filters
  getStudents: async (params = {}) => {
    const response = await apiClient.get('/students', { params });
    return response.data;
  },

  getTrashStudents: async (params = {}) => {
    const response = await apiClient.get('/students/trash', { params });
    return response.data;
  },

  getUniqueLocations: async (params = {}) => {
    const response = await apiClient.get('/students/locations/unique', { params });
    return response.data;
  },

  // Get student by ID
  getStudentById: async (id) => {
    const response = await apiClient.get(`/students/${id}`);
    return response.data;
  },

  // Get current student's own profile
  getMyProfile: async () => {
    const response = await apiClient.get('/students/me');
    return response.data;
  },

  // Create student
  createStudent: async (data) => {
    const response = await apiClient.post('/students', data);
    return response.data;
  },

  // Admin creates student for agent
  createStudentForAgent: async (data) => {
    const response = await apiClient.post('/students/create-for-agent', data);
    return response.data;
  },

  // Update student
  updateStudent: async (id, data) => {
    const response = await apiClient.put(`/students/${id}`, data);
    return response.data;
  },

  // Update current student's own profile
  updateMyProfile: async (data) => {
    const response = await apiClient.put('/students/me', data);
    return response.data;
  },

  // Delete student
  deleteStudent: async (id) => {
    const response = await apiClient.delete(`/students/${id}`);
    return response.data;
  },

  restoreStudent: async (id) => {
    const response = await apiClient.put(`/students/${id}/restore`);
    return response.data;
  },

  permanentlyDeleteStudent: async (id) => {
    const response = await apiClient.delete(`/students/${id}/permanent`);
    return response.data;
  },

  // Get student applications (Using filter on applications endpoint)
  getStudentApplications: async (id) => {
    const response = await apiClient.get(`/applications`, { params: { student_id: id } });
    return response.data;
  },

  // Update academic details (Use main update)
  updateAcademicDetails: async (id, data) => {
    return studentService.updateStudent(id, data);
  },

  // Update passport info (Use main update)
  updatePassportInfo: async (id, data) => {
    return studentService.updateStudent(id, data);
  },

  // Document Management (Parity with Agents)
  uploadDocument: async (id, formData) => {
    const response = await apiClient.post(`/students/${id}/documents`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  uploadBulkDocuments: async (id, formData) => {
    const response = await apiClient.post(`/students/${id}/documents/bulk`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  deleteDocument: async (id, documentName) => {
    const response = await apiClient.delete(`/students/${id}/documents/${documentName}`);
    return response.data;
  },

  // Self-service Document Management
  uploadMyDocument: async (formData) => {
    const response = await apiClient.post('/students/me/documents', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  deleteMyDocument: async (documentName) => {
    const response = await apiClient.delete(`/students/me/documents/${documentName}`);
    return response.data;
  },

  // Get all countries
  getCountries: async () => {
    const response = await apiClient.get('/countries');
    return response.data;
  },

  // Public Student Registration (Draft Flow)
  saveDraftStep1: async (data) => {
    const response = await apiClient.post('/students/draft/step1', data);
    return response.data;
  },

  updateDraftStep: async (tempId, step, data) => {
    const response = await apiClient.put(`/students/draft/${tempId}/step/${step}`, data);
    return response.data;
  },

  completeRegistration: async (tempId, data) => {
    const response = await apiClient.post(`/students/draft/${tempId}/complete`, data);
    return response.data;
  },

  getDraft: async (tempId) => {
    const response = await apiClient.get(`/students/draft/${tempId}`);
    return response.data;
  },

  validateReferral: async (referralCode) => {
    const response = await apiClient.get(`/validate-referral?ref=${referralCode}`);
    return response.data;
  },

  // Draft Document Upload
  uploadDraftDocument: async (tempId, formData) => {
    const response = await apiClient.post(`/students/draft/${tempId}/upload`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  // Bulk Update Data
  getBulkUniqueValues: async (field) => {
    const response = await apiClient.get('/students/bulk/unique-values', { params: { field } });
    return response.data;
  },

  getBulkUpdateCount: async (field, values) => {
    const response = await apiClient.get('/students/bulk/update-count', { params: { field, values } });
    return response.data;
  },

  bulkUpdateStudentData: async (data) => {
    const response = await apiClient.post('/students/bulk/update-data', data);
    return response.data;
  },

  getPossiblePartners: async () => {
    const response = await apiClient.get('/students/bulk/possible-partners');
    return response.data;
  },

  changeRecruitmentPartner: async (id, data) => {
    const response = await apiClient.put(`/students/${id}/recruitment-partner`, data);
    return response.data;
  },

  getFeePayments: async (id) => {
    const response = await apiClient.get(`/students/${id}/fee-payments`);
    return response.data;
  },

  createFeePayment: async (id, formData) => {
    const response = await apiClient.post(`/students/${id}/fee-payments`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  deleteFeePayment: async (id, paymentId) => {
    const response = await apiClient.delete(`/students/${id}/fee-payments/${paymentId}`);
    return response.data;
  },

  getAgentPayouts: async (id) => {
    const response = await apiClient.get(`/students/${id}/agent-payouts`);
    return response.data;
  },

  createAgentPayout: async (id, formData) => {
    const response = await apiClient.post(`/students/${id}/agent-payouts`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  updateAgentPayout: async (id, payoutId, formData) => {
    const response = await apiClient.put(`/students/${id}/agent-payouts/${payoutId}`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  deleteAgentPayout: async (id, payoutId) => {
    const response = await apiClient.delete(`/students/${id}/agent-payouts/${payoutId}`);
    return response.data;
  },

  getRecruitmentPartnerHistory: async () => {
    const response = await apiClient.get('/students/bulk/recruitment-partner-history');
    return response.data;
  },
};

export default studentService;
