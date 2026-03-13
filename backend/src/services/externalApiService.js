const logger = require('../utils/logger');

/**
 * Service to interact with the external "Search and Apply" API
 */
class ExternalApiService {
    static getBaseUrl() {
        return process.env.EXTERNAL_API_BASE_URL;
    }

    /**
     * Fetch all countries from the external API
     */
    static async fetchCountries() {
        try {
            const baseUrl = this.getBaseUrl();
            const response = await fetch(`${baseUrl}/countries`);
            if (response.status === 404) {
                logger.warn('External API returned 404 for countries, returning empty list');
                return { success: true, data: [] };
            }
            if (!response.ok) throw new Error(`External API error: ${response.statusText}`);
            const data = await response.json();
            return data;
        } catch (error) {
            logger.error('Error fetching countries from external API', { error: error.message });
            // Return empty list on failure
            return { success: false, data: [] };
        }
    }

    /**
     * Fetch universities from the external API
     * @param {string} website - Website filter (often same as country)
     */
    static async fetchUniversities(website = '') {
        try {
            const baseUrl = this.getBaseUrl();
            const url = new URL(`${baseUrl}/universities`);
            if (website) url.searchParams.append('website', website);

            const response = await fetch(url.toString());
            if (response.status === 404) return { success: true, data: [] };
            if (!response.ok) throw new Error(`External API error: ${response.statusText}`);
            const data = await response.json();
            return data;
        } catch (error) {
            logger.error('Error fetching universities from external API', { error: error.message });
            return { success: false, data: [] };
        }
    }

    /**
     * Fetch a single university by its external ID
     */
    static async fetchUniversityById(id) {
        try {
            const baseUrl = this.getBaseUrl();
            const response = await fetch(`${baseUrl}/universities/${id}`);
            if (response.status === 404) return { success: false, message: 'University not found' };
            if (!response.ok) throw new Error(`External API error: ${response.statusText}`);
            const data = await response.json();
            return data; // Expected { success: true, data: { ... } }
        } catch (error) {
            logger.error('Error fetching university by ID from external API', { id, error: error.message });
            return { success: false, error: error.message };
        }
    }

    /**
     * Fetch levels for a university
     * @param {string} universityId 
     */
    static async fetchLevels(universityId) {
        try {
            const baseUrl = this.getBaseUrl();
            const response = await fetch(`${baseUrl}/levels?university_id=${universityId}`);
            if (response.status === 404) return { success: true, data: [] };
            if (!response.ok) throw new Error(`External API error: ${response.statusText}`);
            const data = await response.json();
            return data;
        } catch (error) {
            logger.error('Error fetching levels from external API', { error: error.message });
            throw error;
        }
    }

    /**
     * Fetch categories for a university and level
     */
    static async fetchCategories(universityId, level) {
        try {
            const baseUrl = this.getBaseUrl();
            const response = await fetch(`${baseUrl}/categories?university_id=${universityId}&level=${level}`);
            if (response.status === 404) return { success: true, data: [] };
            if (!response.ok) throw new Error(`External API error: ${response.statusText}`);
            const data = await response.json();
            return data;
        } catch (error) {
            logger.error('Error fetching categories from external API', { error: error.message });
            throw error;
        }
    }

    /**
     * Fetch specializations for a university, level, and category
     */
    static async fetchSpecializations(universityId, level, categoryId) {
        try {
            const baseUrl = this.getBaseUrl();
            const response = await fetch(`${baseUrl}/specializations?university_id=${universityId}&level=${level}&course_category_id=${categoryId}`);
            if (response.status === 404) return { success: true, data: [] };
            if (!response.ok) throw new Error(`External API error: ${response.statusText}`);
            const data = await response.json();
            return data;
        } catch (error) {
            logger.error('Error fetching specializations from external API', { error: error.message });
            throw error;
        }
    }

    /**
     * Fetch programs based on filters
     */
    static async fetchPrograms(params) {
        try {
            const baseUrl = this.getBaseUrl();
            const url = new URL(`${baseUrl}/programs`);
            Object.keys(params).forEach(key => {
                if (params[key]) url.searchParams.append(key, params[key]);
            });

            const response = await fetch(url.toString());
            if (response.status === 404) return { success: true, data: [] };
            if (!response.ok) throw new Error(`External API error: ${response.statusText}`);
            const data = await response.json();
            return data;
        } catch (error) {
            logger.error('Error fetching programs from external API', { error: error.message });
            throw error;
        }
    }
}

module.exports = ExternalApiService;
