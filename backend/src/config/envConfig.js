const logger = require('../utils/logger');

const isProduction = process.env.NODE_ENV === 'production';

const trimTrailingSlashes = (value = '') => String(value || '').trim().replace(/\/+$/, '');

/**
 * Resolve the Frontend URL, preferring environment variables.
 * In production, it logs an error if the URL is missing.
 */
const getFrontendUrl = () => {
    const url = trimTrailingSlashes(process.env.FRONTEND_URL || '');
    if (url) return url;

    const msg = 'FRONTEND_URL is not configured in .env file!';
    if (isProduction) {
        logger.error(`CRITICAL: ${msg}`);
    } else {
        logger.warn(`${msg} Falling back to http://localhost:5173 for development.`);
    }
    return 'http://localhost:5173';
};

/**
 * Resolve the Backend URL, preferring environment variables.
 * In production, it logs an error if the URL is missing.
 */
const getBackendUrl = () => {
    const url = trimTrailingSlashes(process.env.BACKEND_PUBLIC_URL || process.env.BACKEND_URL || '');
    if (url) return url;

    const msg = 'BACKEND_URL or BACKEND_PUBLIC_URL is not configured in .env file!';
    const port = process.env.PORT || 5050; // Use port from env or fallback to 5050
    if (isProduction) {
        logger.error(`CRITICAL: ${msg}`);
    } else {
        logger.warn(`${msg} Falling back to http://localhost:${port} for development.`);
    }
    return `http://localhost:${port}`;
};

/**
 * Helper to resolve asset URLs (images/tracking pixels).
 */
const getAssetBaseUrl = () => {
    // If BACKEND_PUBLIC_URL is set, it's usually the best for public assets
    const publicUrl = trimTrailingSlashes(process.env.BACKEND_PUBLIC_URL || '');
    if (publicUrl) return publicUrl;

    // Fallback to Backend URL
    return getBackendUrl();
};

module.exports = {
    getFrontendUrl,
    getBackendUrl,
    getAssetBaseUrl,
    isProduction
};
