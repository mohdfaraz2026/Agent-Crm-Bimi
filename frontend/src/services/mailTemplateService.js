import apiClient from './apiClient';

/**
 * Service for managing University Templates
 */
const mailTemplateService = {
    /**
     * Get all university templates for the logged-in user
     * @param {string} type - optional: 'program' or 'custom'
     */
    getTemplates: async (options = {}) => {
        const params =
            typeof options === 'string'
                ? { type: options }
                : (options || {});
        const response = await apiClient.get('/mail/templates', { params });
        return response.data?.data || response.data;
    },

    getTrashTemplates: async (options = {}) => {
        const params =
            typeof options === 'string'
                ? { type: options }
                : (options || {});
        const response = await apiClient.get('/mail/templates/trash', { params });
        return response.data?.data || response.data;
    },

    /**
     * Get a specific template by ID
     */
    getTemplateById: async (id) => {
        const response = await apiClient.get(`/mail/templates/${id}`);
        return response.data?.data || response.data;
    },

    /**
     * Create a new university template
     */
    createTemplate: async (templateData) => {
        const response = await apiClient.post('/mail/templates', templateData);
        return response.data?.data || response.data;
    },

    /**
     * Update an existing university template
     */
    updateTemplate: async (id, templateData) => {
        const response = await apiClient.put(`/mail/templates/${id}`, templateData);
        return response.data?.data || response.data;
    },

    /**
     * Delete a university template
     */
    deleteTemplate: async (id) => {
        const response = await apiClient.delete(`/mail/templates/${id}`);
        return response.data?.data || response.data;
    },

    restoreTemplate: async (id) => {
        const response = await apiClient.put(`/mail/templates/${id}/restore`);
        return response.data?.data || response.data;
    },

    permanentlyDeleteTemplate: async (id) => {
        const response = await apiClient.delete(`/mail/templates/${id}/permanent`);
        return response.data?.data || response.data;
    },
};

export default mailTemplateService;
