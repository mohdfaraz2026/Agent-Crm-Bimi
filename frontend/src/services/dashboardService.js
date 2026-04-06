import apiClient from './apiClient';

const dashboardService = {
  /**
   * Get dashboard data based on user role
   * Redux thunk fetchDashboardData relies on this method
   */
  getDashboardData: async (role) => {
    let endpoint = '/dashboard/admin';
    
    // Map roles to their respective dashboard endpoints
    if (role === 'AGENT' || role === 'AGENT_STAFF' || role === 'COUNSELLOR' || role === 'COUNSELLOR_STAFF') {
      endpoint = '/dashboard/agent';
    } else if (role === 'STUDENT') {
      endpoint = '/dashboard/student';
    }
    
    const response = await apiClient.get(endpoint);
    return response.data;
  },

  // Direct access methods (if needed by other components)
  getAdminStats: async () => {
    const response = await apiClient.get('/dashboard/admin');
    return response.data;
  },

  getAgentStats: async () => {
    const response = await apiClient.get('/dashboard/agent');
    return response.data;
  },

  getStudentStats: async () => {
    const response = await apiClient.get('/dashboard/student');
    return response.data;
  },

  // Get agent student performance (Aggregated statistics with pagination)
  getAgentPerformance: async (page = 1, limit = 25) => {
    const response = await apiClient.get(`/dashboard/agent-performance?page=${page}&limit=${limit}`);
    return response.data;
  },

  // Export all performance data (with optional date range filtering)
  exportAgentPerformance: async (startDate, endDate) => {
    let url = '/dashboard/agent-performance/export';
    const params = new URLSearchParams();
    
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    
    const queryString = params.toString();
    if (queryString) {
      url += `?${queryString}`;
    }
    
    const response = await apiClient.get(url);
    return response.data;
  }
};

export default dashboardService;
