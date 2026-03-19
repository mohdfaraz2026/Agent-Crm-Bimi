import apiClient from './apiClient';

const documentTemplateService = {
    // Get all templates
    getTemplates: async () => {
        const response = await apiClient.get('/document-templates');
        return response.data;
    },

    // Get template by name
    getTemplateByName: async (name) => {
        const response = await apiClient.get(`/document-templates/${name}`);
        return response.data;
    },

    // Save/Update template
    upsertTemplate: async (templateData) => {
        const response = await apiClient.post('/document-templates/upsert', templateData);
        return response.data;
    },

    // Delete template
    deleteTemplate: async (id) => {
        const response = await apiClient.delete(`/document-templates/${id}`);
        return response.data;
    }
};

export default documentTemplateService;
