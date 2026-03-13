import apiClient from './apiClient';

const commissionPayoutService = {
    /**
     * GET /api/commission-payouts/pending
     * Returns pending payouts grouped by agent.
     */
    getPendingPayouts: async (params = {}) => {
        const response = await apiClient.get('/commission-payouts/pending', { params });
        return response.data;
    },

    /**
     * POST /api/commission-payouts/pay/:applicationId
     * Process a commission payout for a specific application.
     * @param {string} applicationId - Application ID
     * @param {FormData} data - Optional FormData containing 'invoice' file
     */
    processPayment: async (applicationId, data = null) => {
        const response = await apiClient.post(`/commission-payouts/pay/${applicationId}`, data, {
            headers: data ? { 'Content-Type': 'multipart/form-data' } : {},
        });
        return response.data;
    },

    /**
     * GET /api/commission-payouts/paid
     * Returns paid payouts grouped by agent.
     */
    getPaidPayouts: async (params = {}) => {
        const response = await apiClient.get('/commission-payouts/paid', { params });
        return response.data;
    },

    /**
     * GET /api/commission-payouts/invoice/:payoutId
     * Returns full payout data for PDF generation.
     */
    getInvoice: async (payoutId) => {
        const response = await apiClient.get(`/commission-payouts/invoice/${payoutId}`);
        return response.data;
    },
};

export default commissionPayoutService;
