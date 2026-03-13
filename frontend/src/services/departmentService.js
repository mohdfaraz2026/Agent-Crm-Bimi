import apiClient from "./apiClient";

export const departmentService = {
    getAllDepartments: async () => {
        const response = await apiClient.get("/application-departments");
        return response.data;
    },

    createDepartment: async (data) => {
        const response = await apiClient.post("/application-departments", data);
        return response.data;
    },

    updateDepartment: async (id, data) => {
        const response = await apiClient.put(`/application-departments/${id}`, data);
        return response.data;
    },

    deleteDepartment: async (id) => {
        const response = await apiClient.delete(`/application-departments/${id}`);
        return response.data;
    },

    reorderDepartments: async (departments) => {
        const response = await apiClient.put("/application-departments/reorder", { departments });
        return response.data;
    }
};
