import apiClient from './apiClient';

export const applicationService = {
  // Get all applications
  getApplications: async (params = {}) => {
    const response = await apiClient.get('/applications', { params });
    return response.data;
  },

  // Get trashed applications (Super Admin only)
  getTrashApplications: async (params = {}) => {
    const response = await apiClient.get('/applications/trash', { params });
    return response.data;
  },

  // Get application by ID
  getApplicationById: async (id) => {
    const response = await apiClient.get(`/applications/${id}`);
    return response.data;
  },

  // Get all applications for a specific student
  getStudentApplications: async (studentId) => {
    const response = await apiClient.get(`/applications/student/${studentId}`);
    return response.data;
  },

  // Create application
  createApplication: async (data) => {
    const response = await apiClient.post('/applications', data);
    return response.data;
  },

  // Update application
  updateApplication: async (id, data) => {
    const response = await apiClient.put(`/applications/${id}`, data);
    return response.data;
  },

  // Delete application
  deleteApplication: async (id) => {
    const response = await apiClient.delete(`/applications/${id}`);
    return response.data;
  },

  // Restore trashed application (Super Admin only)
  restoreApplication: async (id) => {
    const response = await apiClient.put(`/applications/${id}/restore`);
    return response.data;
  },

  // Permanently delete trashed application (Super Admin only)
  permanentlyDeleteApplication: async (id) => {
    const response = await apiClient.delete(`/applications/${id}/permanent`);
    return response.data;
  },

  // Update payment status (paid/unpaid/cancelled)
  updateStatus: async (id, status, notes) => {
    const response = await apiClient.put(`/applications/${id}/status`, { status, notes });
    return response.data;
  },

  // Update stage (dynamic - sends stageId + optional subStageId)
  updateStage: async (id, stageId, subStageId, notes) => {
    const response = await apiClient.put(`/applications/${id}/stage`, { stageId, subStageId, notes });
    return response.data;
  },

  // Update payment with proof files
  updatePayment: async (id, formData) => {
    const response = await apiClient.put(`/applications/${id}/pay`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  },

  // Send application mail
  sendMail: async (id, mailData) => {
    const response = await apiClient.post(`/applications/${id}/send-mail`, mailData);
    return response.data;
  },

  // Submit application (shorthand)
  submitApplication: async (id) => {
    return applicationService.updateStatus(id, 'submitted', 'Application submitted');
  },

  // Upload document
  uploadDocument: async (id, formData) => {
    const response = await apiClient.post(`/applications/${id}/documents`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  // Get status history
  getStatusHistory: async (id) => {
    const response = await apiClient.get(`/applications/${id}/history`);
    return response.data;
  },

  // Get application commission
  getApplicationCommission: async (id) => {
    const response = await apiClient.get(`/applications/${id}/commission`);
    return response.data;
  },

  // Accept offer
  acceptOffer: async (id) => {
    return applicationService.updateStatus(id, 'offer_accepted', 'Offer accepted by student');
  },

  // Mark fee paid
  markFeePaid: async (id, paymentDetails) => {
    return applicationService.updateStatus(id, 'fee_paid', `Fee paid. Ref: ${paymentDetails?.reference || 'N/A'}`);
  },

  // Get students without any applications
  getPendingStudents: async (params = {}) => {
    const response = await apiClient.get('/applications/pending-students', { params });
    return response.data;
  },

  // Get students with existing applications
  getAppliedStudents: async (params = {}) => {
    const response = await apiClient.get('/applications/applied-students', { params });
    return response.data;
  },

  // Get status counts
  getStatusCounts: async () => {
    const response = await apiClient.get('/applications/stats/status-counts');
    return response.data;
  },

  // Get dynamic filter options 
  getFilterOptions: async () => {
    const response = await apiClient.get('/applications/filter-options');
    return response.data;
  },

  // Bulk assign applications to counsellor
  assignCounsellorBulk: async (applicationIds, counsellorId) => {
    const response = await apiClient.put('/applications/assign-counsellor', {
      applicationIds,
      counsellorId
    });
    return response.data;
  },


  // Unassign counsellor from application
  unassignCounsellorFromApplication: async (applicationId, counsellorId) => {
    const response = await apiClient.delete(`/applications/${applicationId}/counsellors/${counsellorId}`);
    return response.data;
  },
  // Upload Visa Letter
  uploadVisaLetter: async (id, formData) => {
    const response = await apiClient.put(`/applications/${id}/visa-letter`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  },

  // Upload Admission Letter
  uploadAdmissionLetter: async (id, formData) => {
    const response = await apiClient.put(`/applications/${id}/admission-letter`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  },
  
  // Remove Admission Letter
  removeAdmissionLetter: async (id) => {
    const response = await apiClient.delete(`/applications/${id}/admission-letter`);
    return response.data;
  },
};

export default applicationService;
