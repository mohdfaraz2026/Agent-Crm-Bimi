import apiClient from './apiClient';

const termService = {
    /**
     * Get the single Terms document
     */
    getTerms: async () => {
        const response = await apiClient.get('/terms');
        return response.data;
    },

    /**
     * Update or create the Terms document
     * @param {Object} data { title, content }
     */
    updateTerms: async (data) => {
        const response = await apiClient.post('/terms', data);
        return response.data;
    }
};

export default termService;
