import apiClient from './apiClient';

export const stageService = {
    // Stage API calls
    getAllStages: async () => {
        const response = await apiClient.get('/stages');
        return response.data;
    },

    createStage: async (data) => {
        const response = await apiClient.post('/stages', data);
        return response.data;
    },

    updateStage: async (id, data) => {
        const response = await apiClient.put(`/stages/${id}`, data);
        return response.data;
    },

    deleteStage: async (id) => {
        const response = await apiClient.delete(`/stages/${id}`);
        return response.data;
    },

    reorderStages: async (stages) => {
        const response = await apiClient.put('/stages/reorder', { stages });
        return response.data;
    },

    // Sub-Stage API calls
    getAllSubStages: async () => {
        const response = await apiClient.get('/stages/sub-stages');
        return response.data;
    },

    createSubStage: async (data) => {
        const response = await apiClient.post('/stages/sub-stages', data);
        return response.data;
    },

    updateSubStage: async (id, data) => {
        const response = await apiClient.put(`/stages/sub-stages/${id}`, data);
        return response.data;
    },

    deleteSubStage: async (id) => {
        const response = await apiClient.delete(`/stages/sub-stages/${id}`);
        return response.data;
    },

    reorderSubStages: async (subStages) => {
        const response = await apiClient.put('/stages/sub-stages/reorder', { subStages });
        return response.data;
    },

    getStagesWithSubStages: async () => {
        const response = await apiClient.get('/stages/with-substages');
        return response.data;
    },
};

export default stageService;
