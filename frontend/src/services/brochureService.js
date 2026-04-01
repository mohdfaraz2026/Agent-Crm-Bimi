import apiClient from './apiClient';

export const brochureService = {
    // Stats
    getStats: async () => {
        const response = await apiClient.get('/brochures/stats');
        return response.data;
    },

    // Frontend Config (API_ENABLED flag)
    getConfig: async () => {
        const response = await apiClient.get('/brochures/config');
        return response.data;
    },

    // Brochure Types
    getBrochureTypes: async (options = {}) => {
        const { onlyDeleted = false } = options;
        const response = await apiClient.get(onlyDeleted ? '/brochures/types/trash' : '/brochures/types');
        return response.data;
    },

    getBrochureTypeById: async (id) => {
        const response = await apiClient.get(`/brochures/types/${id}`);
        return response.data;
    },

    createBrochureType: async (data) => {
        const response = await apiClient.post('/brochures/types', data);
        return response.data;
    },

    updateBrochureType: async (id, data) => {
        const response = await apiClient.put(`/brochures/types/${id}`, data);
        return response.data;
    },

    deleteBrochureType: async (id) => {
        const response = await apiClient.delete(`/brochures/types/${id}`);
        return response.data;
    },

    restoreBrochureType: async (id) => {
        const response = await apiClient.put(`/brochures/types/${id}/restore`);
        return response.data;
    },

    permanentlyDeleteBrochureType: async (id) => {
        const response = await apiClient.delete(`/brochures/types/${id}/permanent`);
        return response.data;
    },

    // Brochure Categories
    getBrochureCategories: async () => {
        const response = await apiClient.get('/brochures/categories');
        return response.data;
    },

    getCategoryById: async (id) => {
        const response = await apiClient.get(`/brochures/categories/${id}`);
        return response.data;
    },

    createCategory: async (data) => {
        const response = await apiClient.post('/brochures/categories', data);
        return response.data;
    },

    updateCategory: async (id, data) => {
        const response = await apiClient.put(`/brochures/categories/${id}`, data);
        return response.data;
    },

    deleteBrochureCategory: async (id) => {
        return await apiClient.delete(`/brochures/categories/${id}`);
    },

    // Brochure Countries
    getBrochureCountries: async () => {
        const response = await apiClient.get('/brochures/countries');
        return response.data;
    },

    createBrochureCountry: async (data) => {
        const response = await apiClient.post('/brochures/countries', data);
        return response.data;
    },

    updateBrochureCountry: async (id, data) => {
        const response = await apiClient.put(`/brochures/countries/${id}`, data);
        return response.data;
    },

    deleteBrochureCountry: async (id, force = false) => {
        return await apiClient.delete(`/brochures/countries/${id}${force ? '?force=true' : ''}`);
    },

    // University Programs
    getAllUniversityPrograms: async (params = {}) => {
        const response = await apiClient.get('/brochures/ups', { params });
        return response.data;
    },

    getUniversityPrograms: async (typeId) => {
        const response = await apiClient.get(`/brochures/types/${typeId}/ups`);
        return response.data;
    },

    getUPById: async (upId) => {
        const response = await apiClient.get(`/brochures/ups/${upId}`);
        return response.data;
    },

    createUniversityProgram: async (data) => {
        const response = await apiClient.post('/brochures/ups', data);
        return response.data;
    },

    updateUniversityProgram: async (upId, data) => {
        const response = await apiClient.put(`/brochures/ups/${upId}`, data);
        return response.data;
    },

    deleteUniversityProgram: async (upId, force = false) => {
        const response = await apiClient.delete(`/brochures/ups/${upId}${force ? '?force=true' : ''}`);
        return response.data;
    },

    // Edu Programs (Custom Programs)
    getAllPrograms: async (upId) => {
        const params = upId ? `?upId=${upId}` : '';
        const response = await apiClient.get(`/brochures/programs${params}`);
        return response.data;
    },

    createProgram: async (data) => {
        const response = await apiClient.post('/brochures/programs', data);
        return response.data;
    },

    updateProgram: async (id, data) => {
        const response = await apiClient.put(`/brochures/programs/${id}`, data);
        return response.data;
    },

    deleteProgram: async (id) => {
        const response = await apiClient.delete(`/brochures/programs/${id}`);
        return response.data;
    },

    // Brochures / Documents
    getBrochures: async (upId) => {
        const response = await apiClient.get(`/brochures/ups/${upId}/brochures`);
        return response.data;
    },

    // Alias used in BrochureCategoryType.jsx
    getBrochuresByUniversity: async (upId) => {
        const response = await apiClient.get(`/brochures/ups/${upId}/brochures`);
        return response.data;
    },

    getBrochureById: async (id) => {
        const response = await apiClient.get(`/brochures/brochures/${id}`);
        return response.data;
    },

    createBrochure: async (upId, formData) => {
        const response = await apiClient.post(`/brochures/ups/${upId}/brochures`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
        return response.data;
    },

    updateBrochure: async (id, data) => {
        const isFormData = data instanceof FormData;
        const response = await apiClient.put(`/brochures/brochures/${id}`, data, {
            headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : {},
        });
        return response.data;
    },

    deleteBrochure: async (id) => {
        const response = await apiClient.delete(`/brochures/brochures/${id}`);
        return response.data;
    },

    restoreBrochure: async (id) => {
        const response = await apiClient.put(`/brochures/brochures/${id}/restore`);
        return response.data;
    },

    permanentlyDeleteBrochure: async (id) => {
        const response = await apiClient.delete(`/brochures/brochures/${id}/permanent`);
        return response.data;
    },

    getAllBrochures: async (options = {}) => {
        const { onlyDeleted = false } = options;
        const response = await apiClient.get(onlyDeleted ? '/brochures/brochures/trash' : '/brochures/all-documents');
        return response.data;
    },

    // ── Custom Programs Integration (for Brochure Upload Doc tab) ──
    getCustomProgramCountries: async () => {
        const response = await apiClient.get('/custom-programs/countries');
        return response.data;
    },

    getCustomProgramUniversities: async (country) => {
        const response = await apiClient.get('/custom-programs/universities', { params: { country } });
        return response.data;
    },

    // ── Agent Assignment Stats ──
    getAssignmentCounts: async () => {
        const response = await apiClient.get('/agent-university/stats/assignment-counts');
        return response.data;
    },
};

export default brochureService;
