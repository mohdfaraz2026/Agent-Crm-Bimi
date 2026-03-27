import apiClient from "./apiClient";

export const agentSourceService = {
  getAllAgentSources: async () => {
    const response = await apiClient.get("/agent-sources");
    return response.data;
  },

  createAgentSource: async (data) => {
    const response = await apiClient.post("/agent-sources", data);
    return response.data;
  },

  updateAgentSource: async (id, data) => {
    const response = await apiClient.put(`/agent-sources/${id}`, data);
    return response.data;
  },

  deleteAgentSource: async (id) => {
    const response = await apiClient.delete(`/agent-sources/${id}`);
    return response.data;
  },

  reorderAgentSources: async (agentSources) => {
    const response = await apiClient.put("/agent-sources/reorder", { agentSources });
    return response.data;
  },
};
