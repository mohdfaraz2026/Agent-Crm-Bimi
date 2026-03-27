import apiClient from './apiClient';

export const counsellorService = {
    // Get all counsellors
    getCounsellors: async (params = {}) => {
        const response = await apiClient.get('/counsellors', { params });
        return response.data;
    },

    // Get counsellor by ID
    getCounsellorById: async (id) => {
        const response = await apiClient.get(`/counsellors/${id}`);
        return response.data;
    },

    // Create counsellor
    createCounsellor: async (data) => {
        const response = await apiClient.post('/counsellors', data);
        return response.data;
    },

    // Update counsellor
    updateCounsellor: async (id, data) => {
        const response = await apiClient.put(`/counsellors/${id}`, data);
        return response.data.data || response.data;
    },

    // Get dashboard statistics
    getDashboardStats: async () => {
        const response = await apiClient.get('/dashboard/agent');
        return response.data;
    },

    // Delete counsellor
    deleteCounsellor: async (id) => {
        const response = await apiClient.delete(`/counsellors/${id}`);
        return response.data;
    },

    // Approve counsellor
    approveCounsellor: async (id, data) => {
        const response = await apiClient.put(`/counsellors/${id}/approve`, data);
        return response.data;
    },

    // Reject counsellor
    rejectCounsellor: async (id, data) => {
        const response = await apiClient.put(`/counsellors/${id}/reject`, data);
        return response.data;
    },

    // Update bank details
    updateBankDetails: async (id, data) => {
        const response = await apiClient.put(`/counsellors/${id}/bank-details`, data);
        return response.data.data || response.data;
    },

    // Upload document
    uploadDocument: async (id, formData) => {
        const response = await apiClient.post(`/counsellors/${id}/documents`, formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return response.data;
    },

    // Upload bulk documents
    uploadBulkDocuments: async (id, formData) => {
        const response = await apiClient.post(`/counsellors/${id}/documents/bulk`, formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return response.data;
    },

    // Get counsellor universities
    getCounsellorUniversities: async (id) => {
        const response = await apiClient.get(`/counsellors/${id}/universities`);
        return response.data;
    },

    // Get counsellor commissions
    getCounsellorCommissions: async (id) => {
        const response = await apiClient.get(`/counsellors/${id}/commissions`);
        return response.data;
    },

    // Delete document
    deleteDocument: async (id, documentName) => {
        const response = await apiClient.delete(`/counsellors/${id}/documents/${documentName}`);
        return response.data;
    },

    // Toggle login permission
    toggleLoginPermission: async (id, canLogin) => {
        const response = await apiClient.patch(`/counsellors/${id}/toggle-permission`, { canLogin });
        return response.data;
    },

    // Update self
    updateMe: async (data) => {
        const response = await apiClient.put('/counsellors/me', data);
        return response.data;
    },

    // Assign departments
    assignDepartments: async (id, departmentIds) => {
        const response = await apiClient.post(`/counsellors/${id}/assign-departments`, { departmentIds });
        return response.data;
    },

    // Assign agents
    assignAgents: async (id, agentIds) => {
        const response = await apiClient.post(`/counsellors/${id}/assign-agents`, { agentIds });
        return response.data;
    },

    // Get assignments
    getAssignments: async (id) => {
        const response = await apiClient.get(`/counsellors/${id}/assignments`);
        return response.data;
    },

    // Assign cities
    assignCities: async (id, cities) => {
        const response = await apiClient.post(`/counsellors/${id}/assign-cities`, { cities });
        return response.data;
    }

};

export default counsellorService;
