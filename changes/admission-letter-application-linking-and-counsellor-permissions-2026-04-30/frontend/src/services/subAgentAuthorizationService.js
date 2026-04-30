import apiClient from './apiClient';

export const subAgentAuthorizationService = {
    /**
     * Issue a new authorization letter to a sub-agent
     */
    issueDocument: async (data) => {
        try {
            const response = await apiClient.post('/sub-agent-authorization-letters/issue', data);
            return response.data;
        } catch (error) {
            throw error.response?.data || error;
        }
    },

    /**
     * Get all issued sub-agent authorization letters
     */
    getIssuedDocuments: async (params) => {
        try {
            const response = await apiClient.get('/sub-agent-authorization-letters/list', { params });
            return response.data;
        } catch (error) {
            throw error.response?.data || error;
        }
    },

    /**
     * Delete an issued sub-agent authorization letter
     */
    deleteIssuedDocument: async (id) => {
        try {
            const response = await apiClient.delete(`/sub-agent-authorization-letters/${id}`);
            return response.data;
        } catch (error) {
            throw error.response?.data || error;
        }
    },

    /**
     * Get the next available reference number for a given template
     */
    getNextRefNo: async (templateId) => {
        try {
            const response = await apiClient.get('/sub-agent-authorization-letters/next-ref', {
                params: { templateId }
            });
            return response.data;
        } catch (error) {
            throw error.response?.data || error;
        }
    }
};
