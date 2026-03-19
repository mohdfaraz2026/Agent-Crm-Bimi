import apiClient from './apiClient';

export const documentService = {
    /**
     * Issue a new authorization letter to an agent
     */
    issueDocument: async (data) => {
        try {
            const response = await apiClient.post('/authorization-letters/issue', data);
            return response.data;
        } catch (error) {
            throw error.response?.data || error;
        }
    },

    /**
     * Get all issued authorization letters
     */
    getIssuedDocuments: async (params) => {
        try {
            const response = await apiClient.get('/authorization-letters/list', { params });
            return response.data;
        } catch (error) {
            throw error.response?.data || error;
        }
    },

    /**
     * Delete an issued authorization letter
     */
    deleteIssuedDocument: async (id) => {
        try {
            const response = await apiClient.delete(`/authorization-letters/${id}`);
            return response.data;
        } catch (error) {
            throw error.response?.data || error;
        }
    },

    /**
     * Get authorization letters for the current agent
     */
    getMyDocuments: async () => {
        try {
            const response = await apiClient.get('/authorization-letters/my-documents');
            return response.data;
        } catch (error) {
            throw error.response?.data || error;
        }
    }
};
