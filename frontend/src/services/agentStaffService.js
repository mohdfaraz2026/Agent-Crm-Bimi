import apiClient from './apiClient';

export const agentStaffService = {
    // Get all staff for the logged-in agent
    getStaffList: async () => {
        const response = await apiClient.get('/agent-staff');
        return response.data;
    },

    // Get staff across all agents (For Admin)
    getStaffForAdmin: async (params = {}) => {
        const queryParams = typeof params === 'string' ? { agentId: params } : params;
        const response = await apiClient.get('/agent-staff/admin/all', { params: queryParams });
        return response.data;
    },

    // Create staff for an agent (Admin/Super Admin only)
    createStaffForAgent: async (data) => {
        const response = await apiClient.post('/agent-staff/admin/create-for-agent', data);
        return response.data;
    },

    // Invite a new staff member
    inviteStaff: async (data) => {
        const response = await apiClient.post('/agent-staff/invite', data);
        return response.data;
    },

    // Update staff details by Agent
    updateStaff: async (id, data) => {
        const response = await apiClient.put(`/agent-staff/${id}`, data);
        return response.data;
    },

    // Toggle staff active/inactive status
    toggleStaffStatus: async (id) => {
        const response = await apiClient.put(`/agent-staff/${id}/status`);
        return response.data;
    },

    // Soft delete staff
    deleteStaff: async (id) => {
        const response = await apiClient.delete(`/agent-staff/${id}`);
        return response.data;
    },

    // Staff Profile Management (For the staff member themselves)
    getProfile: async () => {
        const response = await apiClient.get('/agent-staff/me');
        return response.data;
    },

    updateProfile: async (data) => {
        const response = await apiClient.put('/agent-staff/me', data);
        return response.data;
    },

    // Public Invitation endpoints
    getInvitationDetails: async (token) => {
        const response = await apiClient.get(`/agent-staff/invitation/${token}`);
        return response.data;
    },

    acceptInvitation: async (data) => {
        const response = await apiClient.post('/agent-staff/accept-invitation', data);
        return response.data;
    },

    // Public team-link onboarding
    getTeamReferralDetails: async (referralCode) => {
        const response = await apiClient.get(`/agent-staff/team-referral/${referralCode}`);
        return response.data;
    },

    registerTeamFromReferral: async (data) => {
        const response = await apiClient.post('/agent-staff/team-register', data);
        return response.data;
    }
};
