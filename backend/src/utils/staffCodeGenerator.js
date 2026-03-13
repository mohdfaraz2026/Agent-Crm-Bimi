const Counter = require('../models/Counter');

/**
 * Generates a unique Staff ID in the format STF####
 * Starts from STF10001.
 * Uses Counter.nextSequence for atomic, race-condition-safe generation.
 */
const generateStaffCode = async () => {
    const seq = await Counter.nextSequence('STAFF');
    return `STF${seq}`;
};

module.exports = { generateStaffCode };
