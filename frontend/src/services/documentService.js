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
    },

    /**
     * Issue a new admission letter to a student
     */
    issueAdmissionLetter: async (data) => {
        try {
            const response = await apiClient.post('/admission-letters/issue', data);
            return response.data;
        } catch (error) {
            throw error.response?.data || error;
        }
    },

    /**
     * Get all issued admission letters
     */
    getIssuedAdmissionLetters: async (params) => {
        try {
            const response = await apiClient.get('/admission-letters/list', { params });
            return response.data;
        } catch (error) {
            throw error.response?.data || error;
        }
    },

    deleteIssuedAdmissionLetter: async (id) => {
        try {
            const response = await apiClient.delete(`/admission-letters/${id}`);
            return response.data;
        } catch (error) {
            throw error.response?.data || error;
        }
    },

    /**
     * Get a single admission letter by ID
     */
    getIssuedAdmissionLetterById: async (id) => {
        try {
            const response = await apiClient.get(`/admission-letters/${id}`);
            return response.data;
        } catch (error) {
            throw error.response?.data || error;
        }
    }
};
