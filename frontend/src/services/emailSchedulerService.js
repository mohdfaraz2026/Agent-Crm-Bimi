import apiClient from './apiClient';

const EmailSchedulerService = {
    filterAgents: async (filters) => {
        const response = await apiClient.post('/admin/email-scheduler/filter-agents', filters);
        return response.data;
    },

    generateChunks: async (data) => {
        const response = await apiClient.post('/admin/email-scheduler/generate-chunks', data);
        return response.data;
    },

    scheduleEmails: async (data) => {
        const response = await apiClient.post('/admin/email-scheduler/schedule', data);
        return response.data;
    },

    scheduleSingleEmail: async (data) => {
        const response = await apiClient.post('/admin/email-scheduler/schedule-single', data);
        return response.data;
    },

    sendManualSignupEmail: async (data) => {
        const response = await apiClient.post('/admin/email-scheduler/send-manual-signup-email', data);
        return response.data;
    },

    getSchedules: async () => {
        const response = await apiClient.get('/admin/email-scheduler/schedules');
        return response.data;
    },

    getStats: async (filters = {}) => {
        const response = await apiClient.get('/admin/email-scheduler/get-stats', { params: filters });
        return response.data;
    },
    
    deleteSchedule: async (id) => {
        const response = await apiClient.delete(`/admin/email-scheduler/schedule/${id}`);
        return response.data;
    },

    togglePause: async (id) => {
        const response = await apiClient.post(`/admin/email-scheduler/schedule/${id}/toggle-pause`);
        return response.data;
    }
};

export default EmailSchedulerService;
