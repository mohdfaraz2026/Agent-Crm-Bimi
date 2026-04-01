import apiClient from './apiClient';

export const leafletService = {
    // ── Stats ──
    getStats: async () => {
        const response = await apiClient.get('/leaflets/stats');
        return response.data;
    },

    // ── Types ──
    getLeafletTypes: async (options = {}) => {
        const { onlyDeleted = false } = options;
        const response = await apiClient.get(onlyDeleted ? '/leaflets/types/trash' : '/leaflets/types');
        return response.data;
    },
    createLeafletType: async (data) => {
        const response = await apiClient.post('/leaflets/types', data);
        return response.data;
    },
    updateLeafletType: async (id, data) => {
        const response = await apiClient.put(`/leaflets/types/${id}`, data);
        return response.data;
    },
    deleteLeafletType: async (id) => {
        const response = await apiClient.delete(`/leaflets/types/${id}`);
        return response.data;
    },
    restoreLeafletType: async (id) => {
        const response = await apiClient.put(`/leaflets/types/${id}/restore`);
        return response.data;
    },
    permanentlyDeleteLeafletType: async (id) => {
        const response = await apiClient.delete(`/leaflets/types/${id}/permanent`);
        return response.data;
    },

    // ── Leaflets ──
    getAllLeaflets: async (options = {}) => {
        const { onlyDeleted = false } = options;
        const response = await apiClient.get(onlyDeleted ? '/leaflets/trash' : '/leaflets');
        return response.data;
    },
    getLeafletsByUniversity: async (upId) => {
        const response = await apiClient.get(`/leaflets/up/${upId}`);
        return response.data;
    },
    createLeaflet: async (upId, formData) => {
        const response = await apiClient.post(`/leaflets/up/${upId}`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        return response.data;
    },
    updateLeaflet: async (id, formData) => {
        const response = await apiClient.put(`/leaflets/${id}`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        return response.data;
    },
    deleteLeaflet: async (id) => {
        const response = await apiClient.delete(`/leaflets/${id}`);
        return response.data;
    },
    restoreLeaflet: async (id) => {
        const response = await apiClient.put(`/leaflets/${id}/restore`);
        return response.data;
    },
    permanentlyDeleteLeaflet: async (id) => {
        const response = await apiClient.delete(`/leaflets/${id}/permanent`);
        return response.data;
    },
};
